import { useState } from "react";

const API = "http://127.0.0.1:8000";

export default function App() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [user, setUser] = useState(null);
  const [error, setError] = useState("");

  async function login(e) {
    e.preventDefault();
    setError("");
    try {
      const res = await fetch(`${API}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      if (!res.ok) return setError("Email ya password galat hai");
      const { access_token } = await res.json();

      const me = await fetch(`${API}/auth/me`, {
        headers: { Authorization: `Bearer ${access_token}` },
      });
      if (!me.ok) return setError("User details nahi mili");
      setUser(await me.json());
    } catch {
      setError("Server se connect nahi hua");
    }
  }

  if (user) {
    return (
      <div>
        <h1>Welcome, {user.name}</h1>
        <p>Role: {user.role}</p>
        <button onClick={() => setUser(null)}>Logout</button>
      </div>
    );
  }

  return (
    <form onSubmit={login}>
      <h1>ExtraPlate Login</h1>
      <input type="email" placeholder="Email" value={email}
             onChange={(e) => setEmail(e.target.value)} required />
      <input type="password" placeholder="Password" value={password}
             onChange={(e) => setPassword(e.target.value)} required />
      <button type="submit">Login</button>
      <p>{error}</p>
    </form>
  );
}