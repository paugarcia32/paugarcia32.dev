// Shared by the figures in src/components/jobs

export interface Attempt {
  job: number;
  worker: number;
  start: number;
  end: number;
  crashed: boolean;
  /** When a crashed job becomes visible in the queue again */
  retryAt: number;
}

export const JOBS = 12;
const VISIBILITY_TIMEOUT = 6;
const RESTART = 1;
const CRASHING_JOB = 3;

/** Every attempt of a FIFO queue drained by `workers`, in start order. */
export function simulateQueue(workers: number, crash: boolean): Attempt[] {
  const free = Array<number>(workers).fill(0);
  const pending = Array.from({ length: JOBS }, (_, i) => ({
    job: i + 1,
    ready: 0,
  }));
  const attempts: Attempt[] = [];
  while (pending.length > 0) {
    pending.sort((a, b) => a.ready - b.ready || a.job - b.job);
    const { job, ready } = pending.shift() as (typeof pending)[number];
    const worker = free.indexOf(Math.min(...free));
    const start = Math.max(free[worker], ready);
    const duration = 2 + ((job * 7) % 5) * 0.5;
    const crashed =
      crash && job === CRASHING_JOB && !attempts.some((a) => a.job === job);
    const end = start + (crashed ? duration / 2 : duration);
    const retryAt = start + VISIBILITY_TIMEOUT;
    attempts.push({ job, worker, start, end, crashed, retryAt });
    free[worker] = crashed ? end + RESTART : end;
    if (crashed) pending.push({ job, ready: retryAt });
  }
  return attempts;
}

/**
 * Drives a figure from 0 to duration() simulated seconds. Plays once when
 * scrolled into view, or only on request with reduced motion.
 */
export function createPlayer(
  root: HTMLElement,
  button: HTMLButtonElement,
  speed: number,
  duration: () => number,
  render: (t: number) => void,
) {
  let t = 0;
  let last = 0;
  let raf = 0;

  const stop = () => {
    cancelAnimationFrame(raf);
    raf = 0;
    button.textContent = t >= duration() ? "Replay" : "Play";
  };
  const frame = (now: number) => {
    // Cap the step so a background tab does not skip the animation
    t = Math.min(t + (Math.min(now - last, 100) / 1000) * speed, duration());
    last = now;
    render(t);
    if (t >= duration()) stop();
    else raf = requestAnimationFrame(frame);
  };
  const play = () => {
    if (raf) return;
    if (t >= duration()) t = 0;
    last = performance.now();
    button.textContent = "Pause";
    raf = requestAnimationFrame(frame);
  };

  button.addEventListener("click", () => (raf ? stop() : play()));

  const io = new IntersectionObserver(
    ([entry]) => {
      if (!entry.isIntersecting) return;
      io.disconnect();
      play();
    },
    { threshold: 0.5 },
  );
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) t = duration();
  else io.observe(root);
  render(t);
  stop();

  return {
    restart() {
      io.disconnect();
      stop();
      t = 0;
      play();
    },
    destroy() {
      io.disconnect();
      cancelAnimationFrame(raf);
    },
  };
}
