"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Member = { id: number; name: string };

export default function CouncilRoom({ code }: { code: string }) {
  const [members, setMembers] = useState<Member[]>([]);
  const [name, setName] = useState("");
  // STEP 2: this browser's copy of the status
  const [status, setStatus] = useState("lobby"); //status is the current value and setstatus changes ist and redraws the screen
  const [ready, setReady] = useState(false); //ready is used to check if user has inserted their name

  useEffect(() => {
    // Load the members
    supabase.from("members").select("id, name").eq("council_code", code)
      .then(({ data }) => setMembers(data ?? []));

    // STEP 3a: load the current status for people who refresh or arrive late
    supabase.from("councils").select("status").eq("code", code).maybeSingle()
      .then(({ data }) => { if (data) setStatus(data.status); });

    const channel = supabase
      .channel(`council-${code}`)
      // Someone joined
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "members", filter: `council_code=eq.${code}` },
        (payload) => setMembers((prev) => [...prev, payload.new as Member])
      )
      // STEP 3b: the council's status changed (for people waiting in lobby)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "councils", filter: `code=eq.${code}` },
        (payload) => setStatus(payload.new.status)
      )
      .subscribe();

    // Stop listening when leaving the page
    return () => { supabase.removeChannel(channel); };
  }, [code]);

  async function join() {
    const { error } = await supabase.from("members").insert({ council_code: code, name });
    
    if (error) return alert(error.message);
    setReady(true); //if the user has inserted their name, ready is set to true
  }

  // STEP 2: runs when the button is clicked
  async function startCouncil() { //Updates the status of the council to "started" in the database
    const { data, error } = await supabase
      .from("councils")
      .update({ status: "started" })
      .eq("code", code)
      .select("status")
      .maybeSingle();

    if (error) return alert(error.message); //shows messages if something goes wrong
    if (!data) return alert("Couldn't start the council");
    setStatus(data.status);
  }

  // STEP 4: show a different screen once started
  if (status === "started") {
    return <h1>The council has commenced!</h1>;
  }

  return (
    <div>
      <h1>Council {code}</h1>
      <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" />
     {ready==false ? <button className="btn btn-primary" onClick={join}>join</button>
      : <button className="btn btn-primary" >You're in! Waiting for others</button>}
      <ul>{members.map((m) => <li key={m.id}>{m.name}</li>)}</ul>
      {/* STEP 5: needs at least 2 members */}
      <button
        className="btn btn-primary"
        onClick={startCouncil}
        disabled={members.length < 2} //if less then 2 members, button is disabled
      >
        Commence Council
      </button>
    </div>
  );
}