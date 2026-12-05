"use client";

import { useEffect, useRef, useState } from "react";
import { getSettings, resetDemoData, testSource, updateInstallation, updateSource } from "@/lib/api";
import type { DataSource, Settings, SourceRole } from "@/lib/types";
import { useDemoRevision } from "@/lib/use-demo";

const ROLE: Record<SourceRole, string> = {
  primary_currents: "Primary currents",
  backup_currents: "Backup currents",
  primary_wind: "Primary wind",
  backup_wind: "Backup wind",
};

interface Draft {
  name: string;
  password: string;
  status: DataSource["status"];
  statusDetail: string;
  passwordSaved: boolean;
}

export default function SettingsPage() {
  const rev = useDemoRevision();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const booted = useRef(false);

  useEffect(() => {
    if (rev === 0) return;
    let cancel = false;
    getSettings().then((next) => {
      if (cancel) return;
      setSettings(next);
      if (!booted.current) {
        setName(next.installationName);
        booted.current = true;
      }
      setDrafts((prev) => {
        const out: Record<string, Draft> = {};
        for (const source of next.sources) {
          const existing = prev[source.id];
          out[source.id] = {
            name: existing?.name ?? source.name,
            password: existing?.password ?? "",
            status: source.status,
            statusDetail: source.statusDetail,
            passwordSaved: source.passwordSaved,
          };
        }
        return out;
      });
    });
    return () => {
      cancel = true;
    };
  }, [rev]);

  if (!settings) return <div className="pad">Loading settings…</div>;

  async function saveName() {
    const result = await updateInstallation(name);
    if (!result.ok) {
      setNameError(result.reason);
      return;
    }
    setNameError(null);
    setNote("Installation name saved. Later detection-map exports use it.");
  }

  async function saveSource(source: DataSource, force = false) {
    const draft = drafts[source.id];
    if (!draft) return;
    if (draft.status === "failed" && !force) {
      setConfirmId(source.id);
      return;
    }
    const result = await updateSource(source.id, {
      name: draft.name,
      password: draft.password,
    });
    if (!result.ok) {
      setNote(result.reason);
      return;
    }
    setDrafts((prev) => ({
      ...prev,
      [source.id]: { ...prev[source.id], password: "" },
    }));
    setConfirmId(null);
    setNote(draft.password.trim()
      ? "Source saved. The password is not shown again."
      : "Source name saved.");
  }

  return (
    <div className="page">
      <p className="kicker">This computer</p>
      <h1>Settings</h1>
      <p className="lede">
        The installation name is written on detection-map exports. Ocean and wind sources can be changed here. Passwords are write-only.
      </p>
      {note ? <div className="callout">{note}</div> : null}
      <section className="card">
        <h2>Installation</h2>
        <label className={nameError ? "field invalid" : "field"}>
          <span className="label">Installation name</span>
          <input value={name} onChange={(event) => setName(event.target.value)} />
        </label>
        {nameError ? <p className="err">{nameError}</p> : null}
        <button type="button" className="btn" onClick={() => void saveName()}>Save name</button>
      </section>
      <section className="sources" style={{ marginTop: 14 }}>
        {settings.sources.map((source) => {
          const draft = drafts[source.id];
          if (!draft) return null;
          return (
            <article className="source" key={source.id}>
              <h2>{ROLE[source.role]}</h2>
              <p className="meta">
                Connection: {draft.status === "ok" ? "reachable" : draft.status === "failed" ? "failed" : "untested"}
                {draft.statusDetail ? ` · ${draft.statusDetail}` : ""}
              </p>
              <label className="field">
                <span className="label">Source name</span>
                <input
                  value={draft.name}
                  onChange={(event) => setDrafts((prev) => ({ ...prev, [source.id]: { ...draft, name: event.target.value } }))}
                />
              </label>
              <label className="field">
                <span className="label">Password</span>
                <input
                  type="password"
                  autoComplete="new-password"
                  value={draft.password}
                  placeholder={draft.passwordSaved ? "Saved — not shown again" : "Optional in this demo"}
                  onChange={(event) => setDrafts((prev) => ({ ...prev, [source.id]: { ...draft, password: event.target.value } }))}
                />
              </label>
              <div className="row-actions">
                <button
                  type="button"
                  className="btn secondary"
                  onClick={async () => {
                    const result = await testSource(source.id, draft.name);
                    setNote(result.message);
                  }}
                >
                  Test connection
                </button>
                <button type="button" className="btn" onClick={() => void saveSource(source)}>
                  Save source
                </button>
              </div>
              {confirmId === source.id ? (
                <div className="callout warn">
                  The last connection test failed. Save this source anyway?
                  <div className="row-actions" style={{ marginTop: 8 }}>
                    <button type="button" className="btn" onClick={() => void saveSource(source, true)}>Save anyway</button>
                    <button type="button" className="btn secondary" onClick={() => setConfirmId(null)}>Keep editing</button>
                  </div>
                </div>
              ) : null}
            </article>
          );
        })}
      </section>
      <p className="foot-note">
        This public site plays the recorded 18 Mar 2026 case. Restore puts that case back, including the bottle masks.
        A name containing “timeout” fails the demo connection test. No password is stored in the page after you save.
      </p>
      <button
        type="button"
        className="btn secondary"
        onClick={async () => {
          await resetDemoData();
          window.location.reload();
        }}
      >
        Restore recorded case
      </button>
    </div>
  );
}
