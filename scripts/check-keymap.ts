// Self-check for the ZMK keymap parser: pnpm tsx scripts/check-keymap.ts
import assert from "node:assert/strict";
import { parseKeymap, physicalCode } from "../src/lib/keymap.ts";

const row = (s: string) =>
  s
    .split(" ")
    .map((k) => `&kp ${k}`)
    .join(" ");
const base = [
  row("TAB Q W E R T Y U I O P BSPC"),
  row("LCTRL A S D F G H J K L SEMI SQT"),
  row("LSHFT Z X C V B N M COMMA DOT FSLH ESC"),
  "&kp LGUI &mo 1 &kp SPACE &kp RET &mo 1 &kp RALT",
].join("\n");
const lower = `${"&trans ".repeat(36)} &bt BT_SEL 0 &bt BT_CLR &kp N1 &kp EXCL &none &trans`;

const layers = parseKeymap(`
  // comment with { braces } and bindings = < &kp X >
  / { keymap { compatible = "zmk,keymap";
    default_layer { bindings = < ${base} >; };
    lower_layer { /* block */ bindings = < ${lower} >; };
  }; };`);

assert.equal(layers.length, 2);
assert.deepEqual(
  layers.map((l) => l.name),
  ["default", "lower"],
);
assert.equal(layers[0].keys[1].label, "q");
assert.equal(layers[0].keys[22].label, ";");
assert.deepEqual(layers[0].keys[37], {
  label: "lower",
  kind: "layer",
  target: 1,
});
assert.equal(layers[1].keys[0].kind, "trans");
assert.deepEqual(
  layers[1].keys.slice(36).map((k) => k.label),
  ["bt 1", "bt clr", "1", "!", "", ""],
);
assert.equal(physicalCode("Q"), "KeyQ");
assert.equal(physicalCode("N7"), "Digit7");
assert.equal(physicalCode("SEMI"), "Semicolon");
assert.throws(() => parseKeymap("x { bindings = < &kp A >; };"), /expected 42/);
console.log("keymap parser OK");
