// One-time job: takes CVs out of the open folder. "look" only counts. "move" copies each CV that someone uses into the
// private folder, checks the copy, then points the row at it. "clear" deletes only the files it is
// given by name, and refuses while any row still points to the open folder. Every step can be run again safely.
const OPEN = "public-images";
const FOLDERS = ["resumes", "volunteer-resumes"];
const KINDS: Record<string, string> = { pdf: "application/pdf", doc: "application/msword", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" };

export const run = async (step: string, base: string, key: string, agreed: string[] = [], call: typeof fetch = fetch) => {
  const headers = { apikey: key, Authorization: `Bearer ${key}` };
  const ask = async (path: string, init: RequestInit = {}) => {
    const answer = await call(`${base}${path}`, { ...init, headers: { ...headers, ...(init.headers ?? {}) } });
    if (!answer.ok) throw new Error(`${init.method ?? "GET"} ${path.split("?")[0].replace(/[0-9a-f-]{36}/gi, ":id")}: ${answer.status}`);
    return answer;
  };
  const marker = `/object/public/${OPEN}/`;
  const inOpen = (address: string | null) => {
    const path = address?.split("#")[0].split(marker)[1];
    return path && FOLDERS.includes(path.split("/")[0]) ? decodeURIComponent(path) : null;
  };
  // If it can't see people's profiles, every CV would look unused. Stop instead of guessing.
  const people = await (await ask("/rest/v1/volunteer_profiles?select=user_id&limit=1")).json();
  if (!Array.isArray(people) || !people.length) throw new Error("It can't see any profiles, so it can't tell which CVs are in use. Nothing was changed.");
  const rows: { table: string; id: string; column: string; person: string; address: string; path: string }[] = [];
  for (const [table, idColumn, person] of [["volunteer_profiles", "user_id", "user_id"], ["applications", "id", "volunteer_id"]]) {
    const found = await (await ask(`/rest/v1/${table}?select=${[...new Set([idColumn, person, "resume_url"])].join(",")}&resume_url=not.is.null&limit=1000`)).json();
    for (const row of found) {
      const path = inOpen(row.resume_url);
      if (path) rows.push({ table, id: row[idColumn], column: idColumn, person: row[person], address: row.resume_url, path });
    }
  }
  const files: string[] = [];
  for (const folder of FOLDERS) {
    const found = await (await ask(`/storage/v1/object/list/${OPEN}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prefix: folder, limit: 1000, offset: 0 }) })).json();
    files.push(...found.filter((one: any) => one.id).map((one: any) => `${folder}/${one.name}`));
  }
  const used = new Set(rows.map((row) => row.path));
  const count = { files: files.length, inUse: rows.length, notUsed: files.filter((one) => !used.has(one)).length };
  if (step === "look") return { ...count, unused: files.filter((one) => !used.has(one)).sort() };

  if (step === "move") {
    let moved = 0;
    const missed: string[] = [];
    for (const row of rows) {
      const kind = row.path.split(".").pop()!.toLowerCase();
      if (!KINDS[kind] || !files.includes(row.path)) { missed.push(`${row.table}: ${files.includes(row.path) ? "not a PDF or Word file" : "the file is gone"}`); continue; }
      const body = await (await ask(`/storage/v1/object/${OPEN}/${encodeURI(row.path)}`)).arrayBuffer();
      const path = `${row.person}/${crypto.randomUUID()}.${kind}`;
      await ask(`/storage/v1/object/cvs/${path}`, { method: "POST", headers: { "Content-Type": KINDS[kind] }, body });
      const copy = await (await ask(`/storage/v1/object/cvs/${path}`)).arrayBuffer();
      if (copy.byteLength !== body.byteLength || !body.byteLength) throw new Error("A copy didn't match. Nothing was changed for it.");
      // Only if they haven't changed it in the meantime
      const changed = await (await ask(`/rest/v1/${row.table}?${row.column}=eq.${row.id}&resume_url=eq.${encodeURIComponent(row.address)}`, {
        method: "PATCH", headers: { "Content-Type": "application/json", Prefer: "return=representation" },
        body: JSON.stringify({ resume_url: `${path}#${new URLSearchParams({ name: `My CV.${kind}`, size: String(body.byteLength) })}` }),
      })).json();
      if (changed.length === 1) moved++;
      else missed.push(`${row.table}: changed while moving`);
    }
    return { ...count, moved, missed };
  }

  if (step === "clear") {
    if (rows.length) return { ...count, deleted: 0, stopped: "Some CVs are still in use here. Move them first." };
    const names = agreed.filter((one) => files.includes(one));
    if (!names.length) return { ...count, deleted: 0, stopped: "Give it the names to delete. Use look to get them." };
    await ask(`/storage/v1/object/${OPEN}`, { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prefixes: names }) });
    return { ...count, deleted: names.length, left: files.length - names.length };
  }
  throw new Error("Say look, move or clear.");
};
