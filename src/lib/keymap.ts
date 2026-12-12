// Parses a ZMK .keymap (Corne, 42 keys) into display labels per layer.

export const KEYMAP_REPO = "paugarcia32/corne-config";
const KEYMAP_URL = `https://raw.githubusercontent.com/${KEYMAP_REPO}/HEAD/config/corne.keymap`;
const KEY_COUNT = 42;

export type Key = {
  label: string;
  // "layer" keys switch to `target` while held; "trans" falls through to the base layer.
  kind: "key" | "layer" | "trans";
  target?: number;
  zmk?: string;
};

export type Layer = { name: string; keys: Key[] };

const LABELS: Record<string, string> = {
  SEMI: ";",
  SQT: "'",
  COMMA: ",",
  DOT: ".",
  FSLH: "/",
  BSLH: "\\",
  BSPC: "⌫",
  RET: "enter",
  ENTER: "enter",
  ESC: "esc",
  TAB: "tab",
  SPACE: "space",
  LCTRL: "ctrl",
  RCTRL: "ctrl",
  LSHFT: "shift",
  RSHFT: "shift",
  LGUI: "gui",
  RGUI: "gui",
  LALT: "alt",
  RALT: "alt",
  LEFT_CONTROL: "ctrl",
  RIGHT_CONTROL: "ctrl",
  LEFT_SHIFT: "shift",
  RIGHT_SHIFT: "shift",
  LEFT_META: "gui",
  RIGHT_META: "gui",
  LEFT_ALT: "alt",
  RIGHT_ALT: "alt",
  KP_MULTIPLY: "*",
  EXCL: "!",
  AT: "@",
  HASH: "#",
  DLLR: "$",
  PRCNT: "%",
  CARET: "^",
  AMPS: "&",
  ASTRK: "*",
  LPAR: "(",
  RPAR: ")",
  MINUS: "-",
  EQUAL: "=",
  LBKT: "[",
  RBKT: "]",
  GRAVE: "`",
  UNDER: "_",
  PLUS: "+",
  LBRC: "{",
  RBRC: "}",
  PIPE: "|",
  TILDE: "~",
  LEFT: "←",
  DOWN: "↓",
  UP: "↑",
  RIGHT: "→",
};

// ZMK keycode → KeyboardEvent.code, so physical key presses can light up the drawing.
export function physicalCode(zmk: string): string | undefined {
  if (/^[A-Z]$/.test(zmk)) return `Key${zmk}`;
  const digit = /^N(\d)$/.exec(zmk);
  if (digit) return `Digit${digit[1]}`;
  return {
    SEMI: "Semicolon",
    SQT: "Quote",
    COMMA: "Comma",
    DOT: "Period",
    FSLH: "Slash",
    BSPC: "Backspace",
    RET: "Enter",
    ESC: "Escape",
    TAB: "Tab",
    SPACE: "Space",
    LCTRL: "ControlLeft",
    LSHFT: "ShiftLeft",
    LGUI: "MetaLeft",
    RALT: "AltRight",
    LEFT_CONTROL: "ControlLeft",
    LEFT_SHIFT: "ShiftLeft",
    LEFT_ALT: "AltLeft",
    RIGHT_META: "MetaRight",
  }[zmk];
}

// Column stagger of the Corne, in key units (left half; the right half is mirrored).
const STAGGER = [0.5, 0.5, 0.25, 0, 0.125, 0.25];
const RIGHT_X = 7.5;

/** Position of key `i` (binding order) on a 13.5 × 4.8 unit board; r is rotation in degrees. */
export function cornePosition(i: number) {
  if (i < 36) {
    const row = Math.floor(i / 12);
    const c = i % 12;
    const left = c < 6;
    const col = left ? c : c - 6;
    const stagger = left ? STAGGER[col] : STAGGER[5 - col];
    return { x: left ? col : RIGHT_X + col, y: row + stagger, r: 0 };
  }
  // Thumb row: 3 keys per half; t counts outward→inward on the left, inward→outward on the right.
  const t = i - 36;
  if (t < 3) return { x: 3.5 + t, y: 3.5 + t * 0.1, r: t === 2 ? 15 : 0 };
  const j = t - 3;
  return { x: RIGHT_X - 0.5 + j, y: 3.5 + (2 - j) * 0.1, r: j === 0 ? -15 : 0 };
}

function layerTitle(node: string): string {
  return node.replace(/_layer$/, "");
}

function kpKey(kc: string): Key {
  const digit = /^N(\d)$/.exec(kc);
  return {
    label: LABELS[kc] ?? digit?.[1] ?? kc.toLowerCase(),
    kind: "key",
    zmk: kc,
  };
}

export function parseKeymap(source: string): Layer[] {
  const code = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
  // Only layers inside the keymap node; behaviors (hold-taps etc.) also declare `bindings`.
  const keymap = code.slice(code.search(/"zmk,keymap"/));
  const nodes = [...keymap.matchAll(/([\w-]+)\s*\{([^{}]*)\}/g)]
    .map(([, node, body]) => ({
      node,
      bindings: /bindings\s*=\s*<([^>]*)>/.exec(body)?.[1],
      name: /display-name\s*=\s*"([^"]*)"/.exec(body)?.[1] ?? layerTitle(node),
    }))
    .filter((n) => n.bindings !== undefined);
  const names = nodes.map((n) => n.name);

  const layers = nodes.map(({ node, bindings = "", name }) => {
    const keys = bindings
      .split("&")
      .map((b) => b.trim().split(/\s+/))
      .filter((parts) => parts[0])
      .map(([behavior, ...args]): Key => {
        if (behavior === "trans") return { label: "", kind: "trans" };
        if (behavior === "none") return { label: "", kind: "key" };
        if (behavior === "kp") return kpKey(args[0]);
        if (behavior === "mo") {
          const target = Number(args[0]);
          return {
            label: names[target] ?? `L${target}`,
            kind: "layer",
            target,
          };
        }
        if (behavior === "bt") {
          const [cmd, n] = args;
          return {
            label:
              cmd === "BT_SEL"
                ? `bt ${Number(n) + 1}`
                : cmd.replace(/^BT_/, "bt ").toLowerCase(),
            kind: "key",
          };
        }
        // Hold-taps (&mt, &lt, custom home-row mods): show the tap key.
        if (args.length === 2) return kpKey(args[1]);
        return {
          label: [behavior, ...args].join(" ").toLowerCase(),
          kind: "key",
        };
      });
    if (keys.length !== KEY_COUNT) {
      throw new Error(
        `Layer "${node}" has ${keys.length} keys, expected ${KEY_COUNT}`,
      );
    }
    return { name, keys };
  });

  if (layers.length === 0) throw new Error("No layers found in keymap");
  return layers;
}

export async function getCorneKeymap(): Promise<Layer[]> {
  const res = await fetch(KEYMAP_URL);
  // Fail the build instead of publishing an empty keyboard; the previous deploy stays live.
  if (!res.ok)
    throw new Error(
      `Could not fetch keymap (${res.status}) from ${KEYMAP_URL}`,
    );
  return parseKeymap(await res.text());
}
