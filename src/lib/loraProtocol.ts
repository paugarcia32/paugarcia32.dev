// Timing model of the thesis' LoRa MAC protocol (values from the firmware and the Semtech ToA calculator)

export const TOA_SF12_HEADER = 0.827; // Beacon / Request, 3-byte payload at SF12
export const TOA_DATA: Record<number, number> = {
  7: 0.036,
  8: 0.062,
  9: 0.124,
  10: 0.248,
  11: 0.414,
  12: 0.827,
};
export const toaSchedule = (n: number) => (n <= 1 ? 0.827 : 0.991);

export const REQUEST_WINDOW = 10;
export const SCHEDULE_GAP = 10;
export const SLOT = 5;
export const SLOTS = 4;
export const PROCESSING = 10;
export const BUSY_RETRY = 1;
export const NOT_SCHEDULED_SLEEP = 40;
export const CAD = 0.05; // illustrative: real CAD takes a few symbols
export const WAKE = 0.07; // measured deep_sleep wake-up time
const MAX_ATTEMPTS = 6;

export function calculateOptimalSF(rssi: number, snr: number): number {
  const sensitivitySF = [-125, -127, -130, -132, -135, -137];
  const snrLimit = [-7.5, -10.0, -12.5, -15.0, -17.5, -20.0];
  for (let i = 0; i < 6; i++) {
    if (rssi >= sensitivitySF[i] && snr >= snrLimit[i]) return 7 + i;
  }
  return 12;
}

export type SegKind =
  | "rx"
  | "sleep"
  | "wait"
  | "cad"
  | "cad-busy"
  | "beacon"
  | "request"
  | "schedule"
  | "data"
  | "idle"
  | "process";

export interface Segment {
  kind: SegKind;
  t0: number;
  t1: number;
  label?: string;
  collided?: boolean;
}

export interface NodeInput {
  id: string;
  rssi: number;
  snr: number;
  backoff: number; // seconds, drawn from [0, 7)
}

export interface Lane {
  id: string;
  isGateway: boolean;
  sf?: number;
  slot?: number;
  rssi?: number;
  snr?: number;
  segments: Segment[];
  sleepShare: number;
}

export interface Message {
  type: "beacon" | "request" | "schedule" | "data";
  from: string;
  t0: number;
  t1: number;
  ok: boolean;
}

export interface ProtocolEvent {
  t: number;
  text: string;
}

export interface Phase {
  name: string;
  t0: number;
  t1: number;
}

export interface Simulation {
  cycle: number; // Beacon-to-Beacon period
  end: number; // timeline end (shows the start of the next cycle)
  phases: Phase[];
  slotStarts: number[];
  lanes: Lane[];
  messages: Message[];
  events: ProtocolEvent[];
}

const fmt = (s: number) => `${s.toFixed(1)} s`;

export function simulate(inputs: NodeInput[]): Simulation {
  const events: ProtocolEvent[] = [];
  const messages: Message[] = [];

  const beaconStart = CAD;
  const beaconEnd = beaconStart + TOA_SF12_HEADER;
  const windowEnd = beaconEnd + REQUEST_WINDOW;

  events.push({
    t: 0,
    text: "The gateway listens before talking (CAD) and, with the channel clear, broadcasts a Beacon at SF12 so every node in range can hear it.",
  });
  messages.push({
    type: "beacon",
    from: "GW",
    t0: beaconStart,
    t1: beaconEnd,
    ok: true,
  });

  // --- Discovery: random backoff + CSMA for every node -----------------------------------
  type Attempt = { node: NodeInput; t: number; n: number };
  type Tx = { node: NodeInput; t0: number; t1: number; collided: boolean };
  const queue: Attempt[] = inputs.map((node) => ({
    node,
    t: beaconEnd + node.backoff,
    n: 1,
  }));
  const txs: Tx[] = [];
  const nodeSegs = new Map<string, Segment[]>(inputs.map((n) => [n.id, []]));
  const lastT = new Map<string, number>(inputs.map((n) => [n.id, beaconEnd]));

  if (inputs.length) {
    events.push({
      t: beaconEnd,
      text: `Beacon received. The gateway opens a ${REQUEST_WINDOW} s Request window. To avoid answering at the same instant, each node waits a random time in [0, 7) s: ${inputs
        .map((n) => `${n.id} → ${fmt(n.backoff)}`)
        .join(", ")}.`,
    });
  }

  while (queue.length) {
    queue.sort((a, b) => a.t - b.t);
    const a = queue.shift()!;
    const segs = nodeSegs.get(a.node.id)!;
    segs.push({
      kind: "wait",
      t0: lastT.get(a.node.id)!,
      t1: a.t,
      label: a.n === 1 ? "backoff" : "retry",
    });
    // A preamble already on air is detected; one that starts within the CAD window is not
    const busy = txs.find((tx) => tx.t0 <= a.t && a.t < tx.t1);
    if (busy && a.n < MAX_ATTEMPTS) {
      segs.push({ kind: "cad-busy", t0: a.t, t1: a.t + CAD });
      lastT.set(a.node.id, a.t + CAD);
      events.push({
        t: a.t,
        text: `Node ${a.node.id} senses the channel (CAD) and finds it busy: ${busy.node.id} is on air. It backs off ${BUSY_RETRY} s and tries again.`,
      });
      queue.push({ node: a.node, t: a.t + BUSY_RETRY, n: a.n + 1 });
      continue;
    }
    segs.push({ kind: "cad", t0: a.t, t1: a.t + CAD });
    const tx: Tx = {
      node: a.node,
      t0: a.t + CAD,
      t1: a.t + CAD + TOA_SF12_HEADER,
      collided: false,
    };
    for (const other of txs) {
      if (other.t0 < tx.t1 && tx.t0 < other.t1) {
        other.collided = true;
        tx.collided = true;
      }
    }
    txs.push(tx);
    lastT.set(a.node.id, tx.t1);
  }

  // Requests are registered in arrival order; arrival order is the slot order
  const received = txs
    .filter((tx) => !tx.collided && tx.t1 <= windowEnd)
    .sort((a, b) => a.t1 - b.t1)
    .slice(0, SLOTS);
  const slotOf = new Map(received.map((tx, i) => [tx.node.id, i]));
  const sfOf = new Map(
    inputs.map((n) => [n.id, calculateOptimalSF(n.rssi, n.snr)]),
  );

  for (const tx of txs) {
    const segs = nodeSegs.get(tx.node.id)!;
    segs.push({ kind: "request", t0: tx.t0, t1: tx.t1, collided: tx.collided });
    messages.push({
      type: "request",
      from: tx.node.id,
      t0: tx.t0,
      t1: tx.t1,
      ok: !tx.collided && tx.t1 <= windowEnd,
    });
    if (tx.collided) {
      const partners = txs
        .filter((o) => o !== tx && o.t0 < tx.t1 && tx.t0 < o.t1)
        .map((o) => o.node.id);
      if (partners.every((p) => p > tx.node.id)) {
        events.push({
          t: tx.t0,
          text: `Collision. ${[tx.node.id, ...partners].join(" and ")} sensed a free channel at practically the same instant, so both transmit and the gateway decodes neither Request.`,
        });
      }
    } else if (tx.t1 > windowEnd) {
      events.push({
        t: tx.t0,
        text: `Node ${tx.node.id}'s Request arrives after the window closes, so the gateway ignores it.`,
      });
    } else {
      const slot = slotOf.get(tx.node.id)!;
      events.push({
        t: tx.t1,
        text: `Request from ${tx.node.id} decoded. The gateway stores its ID with RSSI ${tx.node.rssi} dBm and SNR ${tx.node.snr} dB, which gives SF${sfOf.get(tx.node.id)}. It will own slot ${slot}.`,
      });
    }
  }

  // --- Organisation: one Schedule for everybody -----------------------------------------
  const n = received.length;
  const scheduleStart = windowEnd + CAD;
  const scheduleEnd = scheduleStart + toaSchedule(n);
  const slotsStart = scheduleEnd + SCHEDULE_GAP;
  const slotStarts = Array.from(
    { length: SLOTS },
    (_, k) => slotsStart + k * SLOT,
  );
  const processStart = slotsStart + SLOTS * SLOT;
  const cycle = processStart + PROCESSING;
  const end = cycle + CAD + TOA_SF12_HEADER + 1.2;

  messages.push({
    type: "schedule",
    from: "GW",
    t0: scheduleStart,
    t1: scheduleEnd,
    ok: true,
  });
  events.push({
    t: windowEnd,
    text: `The Request window closes. The gateway packs ${n} assignment${n === 1 ? "" : "s"} (ID, SF, slot: 13 bits each) into a single Schedule and sends it at SF12 after another CAD.`,
  });

  // --- Node lanes after the Schedule ---------------------------------------------------
  const lanes: Lane[] = [];
  const missing: string[] = [];
  for (const node of inputs) {
    const segs = nodeSegs.get(node.id)!;
    const t = lastT.get(node.id)!;
    const slot = slotOf.get(node.id);
    if (slot === undefined) {
      segs.push({ kind: "rx", t0: t, t1: scheduleEnd, label: "wait Schedule" });
      const wake = scheduleEnd + NOT_SCHEDULED_SLEEP;
      segs.push({
        kind: "sleep",
        t0: scheduleEnd,
        t1: wake,
        label: `deep sleep ${NOT_SCHEDULED_SLEEP} s`,
      });
      segs.push({ kind: "rx", t0: wake, t1: end, label: "wait Beacon" });
      missing.push(node.id);
    } else {
      const sf = sfOf.get(node.id)!;
      const sleep1 = SCHEDULE_GAP + slot * SLOT;
      const wake = scheduleEnd + sleep1;
      const dataStart = wake + WAKE + CAD;
      const dataEnd = dataStart + TOA_DATA[sf];
      const sleep2 = SCHEDULE_GAP + (SLOTS - 1 - slot) * SLOT;
      segs.push({ kind: "rx", t0: t, t1: scheduleEnd, label: "wait Schedule" });
      segs.push({
        kind: "sleep",
        t0: scheduleEnd,
        t1: wake,
        label: `deep sleep ${sleep1} s`,
      });
      segs.push({ kind: "cad", t0: wake + WAKE, t1: dataStart });
      segs.push({ kind: "data", t0: dataStart, t1: dataEnd, label: `SF${sf}` });
      segs.push({
        kind: "sleep",
        t0: dataEnd,
        t1: dataEnd + sleep2,
        label: `deep sleep ${sleep2} s`,
      });
      segs.push({
        kind: "rx",
        t0: dataEnd + sleep2,
        t1: end,
        label: "wait Beacon",
      });
      messages.push({
        type: "data",
        from: node.id,
        t0: dataStart,
        t1: dataEnd,
        ok: true,
      });
      events.push({
        t: wake,
        text: `Slot ${slot}. The gateway retunes to SF${sf}. Node ${node.id} wakes from deep sleep (~70 ms), checks the channel and sends 1 byte of Data. At SF${sf} that is ${Math.round(TOA_DATA[sf] * 1000)} ms on air.`,
      });
      events.push({
        t: dataEnd + 0.4,
        text: `${node.id} resets its radio to SF12 and deep-sleeps ${sleep2} s: the remaining ${SLOTS - 1 - slot} slot${SLOTS - 1 - slot === 1 ? "" : "s"} plus the gateway's 10 s processing window. It wakes just before the next Beacon.`,
      });
    }
    // Node lanes start in RX, listening for the Beacon
    segs.unshift({ kind: "rx", t0: 0, t1: beaconEnd, label: "wait Beacon" });
    const asleep = segs
      .filter((s) => s.kind === "sleep")
      .reduce(
        (acc, s) =>
          acc + Math.max(0, Math.min(s.t1, cycle) - Math.max(s.t0, 0)),
        0,
      );
    lanes.push({
      id: node.id,
      isGateway: false,
      sf: slot === undefined ? undefined : sfOf.get(node.id),
      slot,
      rssi: node.rssi,
      snr: node.snr,
      segments: segs,
      sleepShare: asleep / cycle,
    });
  }

  events.push({
    t: scheduleEnd,
    text:
      n > 0
        ? `Schedule received. Each node searches for its own ID, applies its SF and computes how long to sleep: 10 s + 5 s × slot. It stores its state in RTC memory and enters deep sleep (~7 µA).${missing.length ? ` ${missing.join(" and ")} ${missing.length === 1 ? "is" : "are"} not listed, so ${missing.length === 1 ? "it sleeps" : "they sleep"} ${NOT_SCHEDULED_SLEEP} s and wait for the next Beacon.` : ""}`
        : `The Schedule is empty: no Request survived. Every node sleeps ${NOT_SCHEDULED_SLEEP} s and waits for the next Beacon.`,
  });

  // --- Gateway lane -------------------------------------------------------------------------
  const owner = new Map(received.map((tx, i) => [i, tx.node.id]));
  const gw: Segment[] = [
    { kind: "cad", t0: 0, t1: beaconStart },
    { kind: "beacon", t0: beaconStart, t1: beaconEnd, label: "Beacon" },
    {
      kind: "rx",
      t0: beaconEnd,
      t1: windowEnd,
      label: "Request window · 10 s",
    },
    { kind: "cad", t0: windowEnd, t1: scheduleStart },
    { kind: "schedule", t0: scheduleStart, t1: scheduleEnd, label: "Sched." },
    {
      kind: "idle",
      t0: scheduleEnd,
      t1: slotsStart,
      label: "nodes set up & sleep · 10 s",
    },
  ];
  slotStarts.forEach((t0, k) => {
    const id = owner.get(k);
    gw.push({
      kind: id ? "rx" : "idle",
      t0,
      t1: t0 + SLOT,
      label: id ? `SF${sfOf.get(id)}` : "free",
    });
    if (!id)
      events.push({
        t: t0,
        text: `Slot ${k} has no owner. The gateway still waits the full 5 s, which keeps the cycle length fixed for everyone.`,
      });
  });
  gw.push({
    kind: "process",
    t0: processStart,
    t1: cycle,
    label: "process & forward · 10 s",
  });
  gw.push({ kind: "cad", t0: cycle, t1: cycle + CAD });
  gw.push({
    kind: "beacon",
    t0: cycle + CAD,
    t1: cycle + CAD + TOA_SF12_HEADER,
    label: "Beacon",
  });
  messages.push({
    type: "beacon",
    from: "GW",
    t0: cycle + CAD,
    t1: cycle + CAD + TOA_SF12_HEADER,
    ok: true,
  });
  lanes.unshift({ id: "GW", isGateway: true, segments: gw, sleepShare: 0 });

  events.push({
    t: processStart,
    text: "All four slots are over. The gateway keeps 10 s to process the readings and forward them over Wi-Fi. The nodes are all asleep.",
  });
  events.push({
    t: cycle,
    text: `A new cycle starts ${fmt(cycle)} after the previous Beacon (measured on hardware: 51.4 s). Without Listen Before Talk, the 1% duty cycle would force at least 82.7 s.`,
  });

  events.sort((a, b) => a.t - b.t);

  return {
    cycle,
    end,
    phases: [
      { name: "Discovery", t0: 0, t1: windowEnd },
      { name: "Organisation", t0: windowEnd, t1: slotsStart },
      { name: "Data slots (TDMA)", t0: slotsStart, t1: processStart },
      { name: "Processing", t0: processStart, t1: cycle },
      { name: "Next", t0: cycle, t1: end },
    ],
    slotStarts,
    lanes,
    messages,
    events,
  };
}
