// Ersatz fuer @minecraft/server-ui im Test: beantwortet Formulare nach Drehbuch.
export const FormCancelationReason = { UserBusy: "UserBusy", UserClosed: "UserClosed" };
let queue = [];
export const script = (answers) => { queue = [...answers]; };
export const rest = () => queue.length;
export const seen = [];
const next = () => queue.shift();

export class ActionFormData {
  constructor() { this.buttons = []; this.head = ""; }
  title(t) { this.head = String(t); return this; }
  body() { return this; }
  button(t, icon) { this.buttons.push(String(t)); (this.icons ??= []).push(icon); return this; }
  async show() {
    seen.push({ title: this.head, buttons: this.buttons.length });
    const want = next();
    if (want === undefined) return { canceled: true };
    const i = typeof want === "number" ? want : this.buttons.findIndex((b) => new RegExp(want).test(b.replace(/§./g, "")));
    if (i < 0 || i >= this.buttons.length) {
      console.error(`TEST Knopf "${want}" fehlt in ${this.head.replace(/§./g, "")}: ${this.buttons.join(" / ").slice(0, 300)}`);
      return { canceled: true };
    }
    return { canceled: false, selection: i };
  }
}
export class ModalFormData {
  title() { return this; }
  dropdown() { return this; }
  toggle() { return this; }
  textField() { return this; }
  submitButton() { return this; }
  async show() { const v = next(); return v === undefined ? { canceled: true } : { canceled: false, formValues: v }; }
}
