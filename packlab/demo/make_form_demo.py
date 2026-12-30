"""Builds the demo add-on "Nebelwerk Abstimmung": an own JSON-UI form (animated, three buttons) and the script that opens it and counts the votes."""
import json, sys, uuid
from pathlib import Path
from PIL import Image

OUT = Path(sys.argv[1]); RP, BP = OUT / "RP", OUT / "BP"
NS = uuid.UUID("0c1a52a4-6b0d-4c1e-9b39-7d1c5a6f2e11"); uid = lambda n: str(uuid.uuid5(NS, n)); V = [0, 1, 0]
def J(root, p, d): p = root / p; p.parent.mkdir(parents=True, exist_ok=True); p.write_text(json.dumps(d, indent=1, ensure_ascii=False), "utf-8")
def tex(name, fill, edge):
    p = RP / "textures/ui/abstimmung" / f"{name}.png"; p.parent.mkdir(parents=True, exist_ok=True)
    im = Image.new("RGBA", (8, 8), fill)
    for i in range(8):
        for q in ((i, 0), (i, 7), (0, i), (7, i)): im.putpixel(q, edge)
    im.save(p); J(RP, f"textures/ui/abstimmung/{name}.json", {"nineslice_size": 2, "base_size": [8, 8]})

head = lambda n: {"name": f"Nebelwerk Abstimmung {n} 0.1.0 preview", "description": "PackLab-Demo", "uuid": uid(n), "version": V, "min_engine_version": [1, 21, 100]}
J(RP, "manifest.json", {"format_version": 2, "header": head("RP"), "modules": [{"type": "resources", "uuid": uid("rm"), "version": V}]})
J(BP, "manifest.json", {"format_version": 2, "header": head("BP"), "modules": [{"type": "script", "language": "javascript", "entry": "scripts/main.js", "uuid": uid("bm"), "version": V}],
  "dependencies": [{"uuid": uid("RP"), "version": V}, {"module_name": "@minecraft/server", "version": "2.0.0"}, {"module_name": "@minecraft/server-ui", "version": "2.0.0"}]})

tex("kasten", (20, 26, 38, 238), (176, 132, 62, 255)); tex("knopf", (44, 58, 78, 255), (96, 112, 134, 255))
tex("knopf_an", (52, 108, 118, 255), (240, 204, 100, 255)); tex("knopf_druck", (232, 190, 96, 255), (255, 244, 200, 255))
img = lambda t, size=("100%", "100%"), **k: {"type": "image", "texture": f"textures/ui/abstimmung/{t}", "size": list(size), **k}
label = lambda text, **k: {"type": "label", "text": text, "shadow": True, "localize": False, **k}
at = lambda a, *off: {"anchor_from": a, "anchor_to": a, "offset": list(off)}
view = lambda src, to: {"binding_type": "view", "source_property_name": src, "target_property_name": to}
MARK = "abstimmung:"
J(RP, "ui/_ui_defs.json", {"ui_defs": ["ui/abstimmung/form.json"]})
J(RP, "ui/server_form.json", {"namespace": "server_form", "main_screen_content/server_form_factory": {"control_ids": {"long_form": "@abstimmung.wahl", "custom_form": "@server_form.custom_form"}}})
row = {"binding_name": "#form_button_text", "binding_type": "collection", "binding_collection_name": "form_buttons"}
J(RP, "ui/abstimmung/form.json", {"namespace": "abstimmung",
  "wahl": {"type": "panel", "size": ["100%", "100%"], "controls": [
    {"normal": {"type": "panel", "bindings": [{"binding_name": "#title_text"}, view(f"(not ((#title_text - '{MARK}') = #title_text))", "#ja"), view("(not #ja)", "#visible")], "controls": [{"form@server_form.long_form": {}}]}},
    {"eigen": {"type": "panel", "bindings": [{"binding_name": "#title_text"}, view(f"(not ((#title_text - '{MARK}') = #title_text))", "#visible")], "controls": [{"fenster@abstimmung.fenster": {}}]}}]},
  "rein": {"anim_type": "offset", "easing": "out_back", "duration": 0.45, "from": [0, 90], "to": [0, 0]},
  "blende": {"anim_type": "alpha", "easing": "out_quad", "duration": 0.35, "from": 0.0, "to": 1.0},
  "fenster": img("kasten", (220, 128), layer=2, offset="@abstimmung.rein", alpha="@abstimmung.blende", propagate_alpha=True, controls=[
    {"titel": label("#titel", **at("top_middle", 0, 9), layer=2, color=[.95, .8, .4], bindings=[{"binding_name": "#title_text"}, view(f"(#title_text - '{MARK}')", "#titel")])},
    {"text": label("#form_text", **at("top_middle", 0, 23), layer=2)},
    {"karten": {"type": "stack_panel", "orientation": "horizontal", "size": [204, 70], **at("bottom_middle", 0, -10), "layer": 2, "collection_name": "form_buttons",
      "factory": {"name": "buttons", "control_name": "abstimmung.karte"}, "bindings": [{"binding_name": "#form_button_length", "binding_name_override": "#collection_length"}]}}]),
  "karte": {"type": "panel", "size": [68, 70], "controls": [{"knopf@common.button": {"size": [62, 66], "$pressed_button_name": "button.form_button_click", "default_control": "default", "hover_control": "hover", "pressed_control": "pressed",
    "bindings": [{"binding_type": "collection_details", "binding_collection_name": "form_buttons"}], "button_mappings": [{"from_button_id": "button.menu_select", "to_button_id": "$pressed_button_name", "mapping_type": "pressed"}, {"from_button_id": "button.menu_ok", "to_button_id": "$pressed_button_name", "mapping_type": "focused"}],
    "controls": [{"default": img("knopf", layer=1)}, {"hover": img("knopf_an", layer=1)}, {"pressed": img("knopf_druck", layer=1)},
      {"bild": {"type": "image", "size": [32, 32], "offset": [0, -7], "layer": 4, "bindings": [{**row, "binding_name": "#form_button_texture", "binding_name_override": "#texture"}]}},
      {"name": label("#form_button_text", **at("bottom_middle", 0, -5), layer=4, bindings=[row])}]}}]}})

(BP / "scripts").mkdir(parents=True, exist_ok=True)
(BP / "scripts/main.js").write_text('''import { world, system } from '@minecraft/server';
import { ActionFormData } from '@minecraft/server-ui';
export const WAHL = [['Wald', 'textures/items/apple'], ['Mine', 'textures/items/diamond_pickaxe'], ['Meer', 'textures/items/fish_raw']];
const stimmen = new Map(); // player name -> choice
function waehlen(player, i) {
  if (!WAHL[i]) return console.warn(`ABSTIMMUNG fehler: ${player.name} wählt ${i}`);
  stimmen.set(player.name, i);
  const stand = WAHL.map((w, k) => `${w[0]} ${[...stimmen.values()].filter(v => v === k).length}`).join(', ');
  world.sendMessage(`${player.name} wählt ${WAHL[i][0]} (${stand})`);
  console.warn(`ABSTIMMUNG wahl: ${player.name}=${WAHL[i][0]} | ${stand}`);
}
function oeffnen(player) {
  const f = new ActionFormData().title('abstimmung:Wohin als Nächstes?').body('Jeder hat eine Stimme');
  for (const [text, icon] of WAHL) f.button(text, icon);
  f.show(player).then(r => r.canceled ? console.warn(`ABSTIMMUNG abgebrochen: ${player.name} (${r.cancelationReason})`) : waehlen(player, r.selection),
    e => console.warn(`ABSTIMMUNG formularfehler: ${player.name}: ${e.message || e}`));
}
system.afterEvents.scriptEventReceive.subscribe(e => {
  const p = e.sourceEntity; if (!p || e.id.split(':')[0] !== 'abstimmung') return;
  if (e.id === 'abstimmung:oeffnen') oeffnen(p);
  if (e.id === 'abstimmung:waehlen') waehlen(p, Number(e.message)); // test hook: same function the form calls
});
''', "utf-8")
