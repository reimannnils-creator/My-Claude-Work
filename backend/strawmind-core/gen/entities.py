import json, os, sys
OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)

OWN = {"created_by_id": "{{user.id}}"}
ADMIN = {"user_condition": {"role": "admin"}}
def own_or_admin(f=None):
    a = {f: "{{user.id}}"} if f else OWN
    return {"$or": [a, ADMIN]}
RLS_USER = {"create": OWN, "read": own_or_admin(), "update": own_or_admin(), "delete": own_or_admin()}
RLS_OWNERFIELD = {"create": ADMIN, "read": own_or_admin("data.owner_id"), "update": ADMIN, "delete": own_or_admin("data.owner_id")}
OWNED_OR = {"$or": [OWN, {"data.owner_id": "{{user.id}}"}, ADMIN]}
RLS_OWNED = {"create": OWN, "read": OWNED_OR, "update": OWNED_OR, "delete": OWNED_OR}
RLS_ADMIN = {"create": ADMIN, "read": ADMIN, "update": ADMIN, "delete": ADMIN}
RLS_PUBLIC_READ = {"create": ADMIN, "read": {}, "update": ADMIN, "delete": ADMIN}

S = lambda **k: dict(type="string", **k)
I = lambda **k: dict(type="integer", **k)
N = lambda **k: dict(type="number", **k)
B = lambda **k: dict(type="boolean", **k)
A = lambda items=None, **k: dict(type="array", items=items or {"type": "object"}, **k)
O = lambda **k: dict(type="object", **k)
SA = lambda: A({"type": "string"})

ents = {
 "Account": ("Abo, Plan und Guthaben je Nutzer – nur das Backend schreibt", {
   "user_id": S(description="User-ID"), "email": S(), "plan": S(enum=["free","plus","pro","business"], default="free"),
   "plan_source": S(enum=["free","store","code","admin","invite"], default="free"), "plan_expires_at": S(format="date-time"),
   "vip": B(default=False), "image_credits": I(default=0), "video_credits": I(default=0), "banned": B(default=False), "note": S()
 }, ["user_id"], RLS_OWNERFIELD | {"read": own_or_admin("data.user_id"), "delete": ADMIN}),
 "UsageLedger": ("Verbrauch je Nutzer und Tag (Nachrichten, Bilder, Agenten-Schritte …)", {
   "user_id": S(), "kind": S(), "amount": N(default=1), "day": S(), "month": S(), "model": S(), "ref": S()
 }, ["user_id","kind"], {"create": ADMIN, "read": own_or_admin("data.user_id"), "update": ADMIN, "delete": ADMIN}),
 "Chat": ("Chat-Verlauf eines Nutzers", {
   "title": S(default="Neuer Chat"), "project_id": S(), "pinned": B(default=False), "mode": S(default="auto"),
   "messages": A(), "last_preview": S(), "summary": S(), "tags": SA(), "owner_id": S()
 }, [], RLS_OWNED),
 "Project": ("Projekt mit Anweisungen, Dateien und Chats", {
   "name": S(), "description": S(), "instructions": S(), "color": S(default="orange"), "symbol": S(default="folder"), "owner_id": S()
 }, ["name"], RLS_OWNED),
 "Memory": ("Gemerkter Fakt über den Nutzer", {
   "text": S(), "source": S(enum=["user","ai"], default="user"), "pinned": B(default=False), "owner_id": S()
 }, ["text"], RLS_OWNED),
 "Media": ("Erzeugte Medien (Bild, Video, Audio, Musik, Podcast, App, Datei, Präsentation)", {
   "kind": S(enum=["image","video","audio","music","podcast","app","file","presentation"]), "title": S(), "prompt": S(),
   "url": S(), "file_uri": S(), "mime": S(), "chat_id": S(), "task_id": S(), "owner_id": S(), "meta": O()
 }, ["kind"], {"create": OWN, "read": {"$or": [OWN, {"data.owner_id": "{{user.id}}"}, ADMIN]}, "update": own_or_admin(), "delete": {"$or": [OWN, {"data.owner_id": "{{user.id}}"}, ADMIN]}}),
 "CloudFile": ("Datei in StrawCloud", {
   "name": S(), "mime": S(), "size": I(default=0), "url": S(), "file_uri": S(), "folder": S(default=""), "source": S(default="upload"), "owner_id": S()
 }, ["name"], {"create": OWN, "read": {"$or": [OWN, {"data.owner_id": "{{user.id}}"}, ADMIN]}, "update": own_or_admin(), "delete": {"$or": [OWN, {"data.owner_id": "{{user.id}}"}, ADMIN]}}),
 "Note": ("Notiz (StrawNotes)", {
   "title": S(), "body": S(), "tags": SA(), "pinned": B(default=False), "color": S(default="yellow"), "owner_id": S()
 }, [], {"create": OWN, "read": {"$or": [OWN, {"data.owner_id": "{{user.id}}"}, ADMIN]}, "update": {"$or": [OWN, {"data.owner_id": "{{user.id}}"}, ADMIN]}, "delete": {"$or": [OWN, {"data.owner_id": "{{user.id}}"}, ADMIN]}}),
 "CalEvent": ("Termin (StrawDate)", {
   "title": S(), "date": S(description="YYYY-MM-DD"), "time": S(description="HH:mm"), "end_time": S(), "note": S(), "all_day": B(default=False), "owner_id": S()
 }, ["title","date"], {"create": OWN, "read": {"$or": [OWN, {"data.owner_id": "{{user.id}}"}, ADMIN]}, "update": {"$or": [OWN, {"data.owner_id": "{{user.id}}"}, ADMIN]}, "delete": {"$or": [OWN, {"data.owner_id": "{{user.id}}"}, ADMIN]}}),
 "QRLink": ("Getrackter QR-Code mit Weiterleitung", {
   "code": S(), "target_url": S(), "label": S(), "scans": I(default=0), "last_scan": S(format="date-time"), "owner_id": S()
 }, ["code","target_url"], RLS_OWNED),
 "Survey": ("Umfrage", {
   "title": S(), "description": S(), "questions": A(), "share_code": S(), "is_active": B(default=True), "owner_id": S()
 }, ["title"], RLS_OWNED),
 "SurveyResponse": ("Antwort auf eine Umfrage", {
   "survey_id": S(), "voter_key": S(), "answers": O()
 }, ["survey_id"], RLS_ADMIN),
 "LivingDoc": ("Lebendes Dokument, das sich aus Quellen aktualisiert", {
   "title": S(), "content": S(), "source_urls": SA(), "schedule": S(enum=["hourly","daily","weekly"], default="daily"),
   "last_updated": S(format="date-time"), "is_public": B(default=False), "version": I(default=0), "owner_id": S()
 }, ["title"], RLS_OWNED),
 "DocVersion": ("Alte Fassung eines lebenden Dokuments", {
   "doc_id": S(), "owner_id": S(), "content": S(), "version": I()
 }, ["doc_id"], RLS_OWNERFIELD),
 "Tournament": ("KI-Turnier: mehrere Modelle, gleiche Aufgabe", {
   "task": S(), "prompt": S(), "models": SA(), "results": A(), "voted_model": S(), "status": S(enum=["running","open","voted"], default="running"), "owner_id": S()
 }, ["prompt"], RLS_OWNED),
 "ModelRating": ("ELO-Wertung je Modell", {
   "model": S(), "elo": N(default=1000), "wins": I(default=0), "losses": I(default=0)
 }, ["model"], RLS_PUBLIC_READ),
 "UserApp": ("Von der KI gebaute Web-App", {
   "slug": S(), "title": S(), "description": S(), "html_url": S(), "is_published": B(default=False), "version": I(default=1), "owner_id": S()
 }, ["slug","title"], {"create": OWN, "read": {"$or": [OWN, {"data.owner_id": "{{user.id}}"}, ADMIN]}, "update": {"$or": [OWN, {"data.owner_id": "{{user.id}}"}, ADMIN]}, "delete": {"$or": [OWN, {"data.owner_id": "{{user.id}}"}, ADMIN]}}),
 "Presentation": ("Präsentation (Folien als HTML 1280×720)", {
   "title": S(), "topic": S(), "status": S(enum=["draft","generating","ready","error"], default="draft"), "slides": A(),
   "theme": O(), "task_id": S(), "owner_id": S(), "error": S()
 }, ["title"], {"create": OWN, "read": {"$or": [OWN, {"data.owner_id": "{{user.id}}"}, ADMIN]}, "update": {"$or": [OWN, {"data.owner_id": "{{user.id}}"}, ADMIN]}, "delete": {"$or": [OWN, {"data.owner_id": "{{user.id}}"}, ADMIN]}}),
 "AgentTask": ("Langlaufende Agenten-Aufgabe (wie Claude): Ziel, Plan, Verlauf, Status", {
   "owner_id": S(), "title": S(), "goal": S(), "kind": S(default="general"),
   "status": S(enum=["queued","running","waiting","sleeping","done","failed","stopped","paused"], default="queued"),
   "model": S(), "todos": A(), "progress": S(), "transcript": A(), "step_count": I(default=0), "max_steps": I(default=200),
   "next_run_at": S(format="date-time"), "lock_until": S(format="date-time"), "lock_id": S(), "deliverables": A(),
   "last_error": S(), "pending_question": O(), "inbox": A(), "started_at": S(format="date-time"), "finished_at": S(format="date-time"),
   "event_seq": I(default=0), "result": S(), "result_paths": SA(), "settings": O(), "chat_id": S()
 }, ["owner_id","goal"], RLS_OWNERFIELD),
 "AgentEvent": ("Einzelner Schritt im Verlauf einer Agenten-Aufgabe", {
   "task_id": S(), "owner_id": S(), "seq": I(), "kind": S(), "title": S(), "detail": S(), "tool": S(), "data": O()
 }, ["task_id"], RLS_OWNERFIELD),
 "AgentFile": ("Datei im Arbeitsordner einer Agenten-Aufgabe", {
   "task_id": S(), "owner_id": S(), "path": S(), "content": S(), "url": S(), "mime": S(), "size": I(default=0), "version": I(default=1)
 }, ["task_id","path"], RLS_OWNERFIELD),
 "Notification": ("Mitteilung an einen Nutzer", {
   "owner_id": S(), "title": S(), "body": S(), "link": S(), "read": B(default=False)
 }, ["owner_id","title"], {"create": ADMIN, "read": own_or_admin("data.owner_id"), "update": own_or_admin("data.owner_id"), "delete": own_or_admin("data.owner_id")}),
 "DiscountCode": ("Aktions- oder Rabattcode", {
   "code": S(), "label": S(), "kind": S(enum=["plan","credits"], default="plan"), "plan": S(enum=["plus","pro","business"]),
   "months": I(default=1), "image_credits": I(default=0), "video_credits": I(default=0), "valid_until": S(format="date-time"),
   "max_redemptions": I(default=1), "redemptions": I(default=0), "active": B(default=True)
 }, ["code"], RLS_ADMIN),
 "CodeRedemption": ("Wer hat welchen Code eingelöst", {
   "code_id": S(), "code": S(), "user_id": S(), "grants": O()
 }, ["code_id","user_id"], RLS_ADMIN),
 "Invite": ("Operator-Einladung (Business)", {
   "code": S(), "owner_id": S(), "plan": S(default="plus"), "months": I(default=1), "max_uses": I(default=5), "uses": I(default=0),
   "used_by": SA(), "active": B(default=True)
 }, ["code","owner_id"], RLS_ADMIN),
 "Announcement": ("Ankündigung an alle Nutzer", {
   "text": S(), "level": S(enum=["info","warning","success"], default="info"), "active": B(default=True), "until": S(format="date-time")
 }, ["text"], RLS_PUBLIC_READ),
 "AppSetting": ("Einstellung (Prompts, Modelle, Limits) – nur Admin", {
   "key": S(), "value": S()
 }, ["key"], RLS_ADMIN),
 "AdminAudit": ("Protokoll jeder Admin-Änderung", {
   "admin_id": S(), "admin_email": S(), "action": S(), "target": S(), "detail": O()
 }, ["action"], RLS_ADMIN),
 "Report": ("Gemeldeter Inhalt", {
   "kind": S(), "ref_id": S(), "reason": S(), "reporter_id": S(), "status": S(enum=["open","done","dismissed"], default="open")
 }, ["kind","ref_id"], {"create": {"user_condition": {"role": "user"}} , "read": ADMIN, "update": ADMIN, "delete": ADMIN}),
 "Subscription": ("App-Store-Abo", {
   "user_id": S(), "product_id": S(), "original_transaction_id": S(), "transaction_id": S(), "plan": S(),
   "expires_at": S(format="date-time"), "environment": S(), "status": S()
 }, ["user_id","product_id"], RLS_ADMIN),
}
# Report create: any signed-in user. Use $or user roles.
ents["Report"][3]["create"] = {"$or": [{"user_condition": {"role": "user"}}, ADMIN]}

for name, (desc, props, req, rls) in ents.items():
    doc = {"name": name, "type": "object", "description": desc, "properties": props, "required": req, "rls": rls}
    with open(os.path.join(OUT, name + ".jsonc"), "w") as f:
        json.dump(doc, f, ensure_ascii=False, indent=2)

user = {"name": "User", "type": "object", "properties": {
  "display_name": S(), "language": S(default="de"), "design_style": S(default="classic"), "theme": S(default="strawmind"),
  "appearance": S(default="system"), "kids_mode": B(default=False), "voice": S(default="river"), "ai_consent_at": S(format="date-time"),
  "avatar_url": S(), "bio": S(), "memory_enabled": B(default=True)
}}
with open(os.path.join(OUT, "User.jsonc"), "w") as f:
    json.dump(user, f, ensure_ascii=False, indent=2)
print(len(ents) + 1, "Dateien")
