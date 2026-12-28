import { useEffect, useRef, useState } from "react";
import { Bell, Heart, LogOut, Copy, Link2 } from "lucide-react";
import { supabase } from "./lib/supabase";
import { enablePush, listenForMessages } from "./lib/firebase";


export default function App() {
  const [session, setSession] = useState(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authMode, setAuthMode] = useState("signin");
  const [profile, setProfile] = useState(null);
  const [demoMode, setDemoMode] = useState(false);
  const [partner, setPartner] = useState(null);
  const [pair, setPair] = useState(null);
  const [myStatus, setMyStatus] = useState("available");
  const [partnerStatus, setPartnerStatus] = useState("available");
  const [pairCode, setPairCode] = useState("");
  const [enterCode, setEnterCode] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const userId = session?.user?.id;
  const currentUser = useRef(null);
  currentUser.current = userId;
  const connected = Boolean(pair && partner);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => listener.subscription.unsubscribe();
  }, []);

  // Reset everything when the user changes, then load their data
  useEffect(() => {
    setProfile(null);
    setPartner(null);
    setPair(null);
    setMyStatus("available");
    setPartnerStatus("available");
    setPairCode("");
    setEnterCode("");
    setMessage("");
    if (!userId) return;
    setLoading(true);
    loadEverything().finally(() => setLoading(false));
  }, [userId]);

  // While waiting for a partner to use the code, check every 5 seconds
  useEffect(() => {
    if (!userId || loading || connected) return;
    const timer = setInterval(loadEverything, 5000);
    return () => clearInterval(timer);
  }, [userId, loading, connected]);

  // Live partner status, removed on sign out or partner change
  useEffect(() => {
    if (!partner?.id) return;
    const channel = supabase
      .channel(`partner-status-${partner.id}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "profiles", filter: `id=eq.${partner.id}` },
        (payload) => setPartnerStatus(payload.new.status || "available")
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [partner?.id]);
  useEffect(() => {
  let unsubscribe;

  listenForMessages().then((cleanup) => {
    unsubscribe = cleanup;
  });

  return () => {
    unsubscribe?.();
  };
}, []);

  async function loadEverything() {
    const uid = session.user.id;
    try {
      let { data: me, error } = await supabase.from("profiles").select("*").eq("id", uid).maybeSingle();
      if (error) throw error;

      if (!me) {
        const created = await supabase
          .from("profiles")
          .upsert({ id: uid, email: session.user.email }, { onConflict: "id" })
          .select()
          .single();
        if (created.error) throw created.error;
        me = created.data;
      }
      if (currentUser.current !== uid) return;
      setProfile(me);
      setMyStatus(me.status || "available");
      if (!me.pair_id) return;

      const { data: pairData, error: pairError } = await supabase
        .from("pairs").select("*").eq("id", me.pair_id).maybeSingle();
      if (pairError) throw pairError;
      if (!pairData) return;

      const otherId = pairData.user_a === uid ? pairData.user_b : pairData.user_a;
      if (!otherId) return;

      const { data: other, error: otherError } = await supabase
        .from("profiles").select("id,email,status").eq("id", otherId).maybeSingle();
      if (otherError) throw otherError;
      if (!other || currentUser.current !== uid) return;

      setPair(pairData);
      setPartner(other);
      setPartnerStatus(other.status || "available");
    } catch (e) {
      console.error("Loading failed:", e);
      if (currentUser.current === uid) setMessage(e.message);
    }
  }

  // Runs an action with a busy state, and always clears it
  async function run(action) {
    setBusy(true);
    setMessage("");
    try {
      await action();
    } catch (e) {
      console.error(e);
      setMessage(e.message || "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }
function enterDemoMode() {
  setDemoMode(true);
  setProfile({ email: "you@example.com" });
  setPair({ id: "demo-pair" });
  setPartner({
    id: "demo-partner",
    email: "partner@example.com"
  });
  setMyStatus("available");
  setPartnerStatus("busy");
  setMessage("You're testing Together in Demo Mode.");
}


function signIn(e) {
  e.preventDefault();

  run(async () => {
    const credentials = {
      email: email.trim(),
      password
    };

    const redirectUrl = `${window.location.origin}${import.meta.env.BASE_URL}`;

    const { data, error } = authMode === "signup"
      ? await supabase.auth.signUp({
          ...credentials,
          options: {
            emailRedirectTo: redirectUrl
          }
        })
      : await supabase.auth.signInWithPassword(credentials);

    if (error) throw error;

    setPassword("");

    if (authMode === "signup" && !data.session) {
      setMessage(
        "Account created successfully! Please check your email and click the confirmation link to activate your account."
      );
    } else {
      setMessage("Successfully logged in!");
    }
  });
}


  async function changeStatus() {
  if (demoMode) {
    setMyStatus(prev =>
      prev === "available" ? "busy" : "available"
    );
    return;
  }

  const next = myStatus === "available" ? "busy" : "available";

  setBusy(true);

  try {
    const { error } = await supabase
      .from("profiles")
      .update({ status: next })
      .eq("id", session.user.id);

    if (error) {
      setMessage(error.message);
      return;
    }

    setMyStatus(next);

    if (next === "available" && partner?.id) {
      await supabase.functions.invoke("notify-partner", {
        body: { partnerId: partner.id }
      });
    }
  } catch (error) {
    setMessage(error.message);
  } finally {
    setBusy(false);
  }
}

  const createCode = () => run(async () => {
    const { data, error } = await supabase.rpc("create_pair_invite");
    if (error) throw error;
    setPairCode(data);
  });

  const joinPair = () => run(async () => {
    const { error } = await supabase.rpc("join_pair_with_code", {
      invite_code: enterCode.trim().toUpperCase()
    });
    if (error) throw error;
    setMessage("Connected!");
    await loadEverything();
  });

  const registerNotifications = () => run(async () => {
    const token = await enablePush();
    if (!token) throw new Error("Notifications weren't enabled. Check your browser permissions.");
    const { error } = await supabase.from("device_tokens").upsert(
      { user_id: userId, token, platform: "web" },
      { onConflict: "token" }
    );
    if (error) throw error;
    setMessage("Notifications enabled on this phone.");
  });

  const copyCode = () => run(async () => {
    await navigator.clipboard.writeText(pairCode);
    setMessage("Pairing code copied.");
  });

  const signOut = () => run(async () => {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  });

  if (!supabase) return <main className="shell"><section className="panel"><Heart/><h1>Together</h1><p>Add your Supabase settings to the .env file to get started.</p></section></main>;

  return <main className="shell">
    <header><div className="brand"><span className="heart"><Heart size={19}/></span><span>Together</span></div>
      {session && <button className="icon-btn" onClick={signOut} aria-label="Sign out"><LogOut size={18}/></button>}
    </header>

    {!session && !demoMode ? <section className="panel auth">
      <div className="eyebrow">JUST THE TWO OF YOU</div><h1>Stay in sync.</h1>
      <p className="muted">A tiny private space to see when your person is available.</p>
      <form onSubmit={signIn}>
        <label>Email<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required autoComplete="email"/></label>
        <label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} required minLength={6} autoComplete={authMode==="signup"?"new-password":"current-password"}/></label>
        <button type="submit" className="primary" disabled={busy}>{busy ? "Please wait…" : authMode==="signup" ? "Create account" : "Sign in"}</button>
      </form>

<button
  className="secondary"
  onClick={enterDemoMode}
>
  Enter Demo Mode
</button>
      <button type="button" className="text-btn" onClick={()=>{ setAuthMode(authMode==="signup"?"signin":"signup"); setMessage(""); }}>{authMode==="signup"?"Already have an account? Sign in":"New here? Create an account"}</button>
      {message && <p className="message" role="status">{message}</p>}
    </section> : <section className="panel">
      <div className="eyebrow">YOUR PRIVATE CONNECTION</div><h1>Hello{profile?.email ? `, ${profile.email.split("@")[0]}` : ""}.</h1>
      {loading ? <p className="muted">Loading…</p> : !connected ? <div className="connect">
        <p className="muted">Connect your two accounts with a one-time code.</p>
        <button className="primary" onClick={createCode} disabled={busy}><Link2 size={17}/> Create pairing code</button>
        {pairCode && <div className="codebox"><strong>{pairCode}</strong><button className="icon-btn" onClick={copyCode} aria-label="Copy pairing code"><Copy size={17}/></button></div>}
        <div className="or">OR</div>
        <label>Enter your partner's code<input value={enterCode} onChange={e=>setEnterCode(e.target.value.toUpperCase())} placeholder="e.g. ABC12345" maxLength={8}/></label>
        <button className="secondary" onClick={joinPair} disabled={busy || !enterCode.trim()}>Connect</button>
      </div> : <>
        <div className="status-card">
          <div className="person"><span className="avatar">Y</span><div><strong>You</strong><small>Your availability</small></div><span className={`pill ${myStatus}`}>{myStatus}</span></div>
          <div className="person"><span className="avatar partner">♥</span><div><strong>Your partner</strong><small>Partner's availability</small></div><span className={`pill ${partnerStatus}`}>{partnerStatus}</span></div>
        </div>
        <button className={`toggle ${myStatus}`} onClick={changeStatus} disabled={busy} aria-label="Toggle availability">
          <span className="toggle-dot"/><span>I'm {myStatus}</span>
        </button>
        <p className="hint">Tap to switch between available and busy.</p>
        <button className="secondary notification" onClick={registerNotifications} disabled={busy}><Bell size={17}/> Enable notifications</button>
      </>}
      {message && <p className="message" role="status">{message}</p>}
    </section>}
    <footer>Private by design. Only your paired partner can see your status.</footer>
  </main>;
}
