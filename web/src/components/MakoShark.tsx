import { useEffect, useRef, useState } from "react";
import { PixelIcon } from "./PixelIcon";

const width = 1120;
const height = 900;

// Draw the light falling on the shark once, then sample it as a field of grains.
function makeStudy() {
  const plate = document.createElement("canvas");
  plate.width = width;
  plate.height = height;
  const ctx = plate.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;

  const shade = (x: number, y: number, endX: number, endY: number, ...colors: string[]) => {
    const ramp = ctx.createLinearGradient(x, y, endX, endY);
    colors.forEach((color, i) => ramp.addColorStop(i / (colors.length - 1), color));
    return ramp;
  };
  const paint = (path: string, color: string | CanvasGradient) => {
    ctx.fillStyle = color;
    ctx.fill(new Path2D(path));
  };

  ctx.save();
  ctx.translate(553, 465);
  ctx.rotate(-0.27);
  ctx.translate(-553, -440);
  const fin = shade(406, 228, 555, 320, "#efffc8", "#65debc", "#164e53", "#073232");
  paint("M334 344 Q407 307 444 250 Q487 184 552 143 Q567 133 562 154 Q535 255 591 349 Z", fin);
  paint("M277 516 Q259 579 178 666 Q242 661 400 543 Z", "#307778");
  paint("M722 403 L784 355 L796 417 Z M720 460 L797 506 L772 446 Z", "#2b7973");
  paint("M593 483 Q618 543 725 574 L683 472 Z", "#438d87");
  paint("M808 408 Q868 402 894 352 Q962 216 1055 179 Q969 305 949 406 Q933 479 1023 609 Q960 597 891 493 Q869 462 810 453 Z",
    shade(919, 367, 992, 416, "#d3ffc4", "#52c6aa", "#195b5e", "#438480"));
  const body = new Path2D("M76 451 Q120 405 218 354 C402 249 541 286 708 366 Q808 412 896 405 L905 455 Q812 445 673 500 Q424 618 235 541 Q197 535 162 496 Q56 465 76 451 Z");
  ctx.fillStyle = shade(375, 288, 414, 571, "#e1ffbb", "#84f9c9", "#28988e", "#10484e", "#06303c", "#99dfcd");
  ctx.fill(body);
  ctx.save();
  ctx.clip(body);
  paint("M56 449 Q193 357 375 362 T717 404 Q509 341 424 335 Q205 328 56 449", "#dfffba65");
  paint("M66 435 Q138 497 241 466 C400 412 543 468 692 442 Q824 419 889 433 Q763 437 676 497 L414 618 L56 523 Z",
    shade(220, 441, 245, 560, "#e0ffcf", "#92d3ba", "#368582", "#0d383a"));
  paint("M127 473 Q169 488 284 472 Q204 485 201 504 Q182 505 150 492 Z", "#04191b");
  paint("M161 500 Q198 519 264 492 Q196 532 161 500", "#c1ffd7");
  paint("M145 440 Q168 429 175 436 Q164 441 145 440", "#062a2b");
  for (let i = 0; i < 5; i++) {
    const x = 315 + i * 17;
    const y = 384 + i * 3;
    paint(`M${x} ${y} q-28 44 3 ${110 - i * 10} q-17 -55 -3 ${-110 + i * 10}`, "#052629");
  }
  ctx.restore();
  paint("M394 472 Q453 449 515 501 Q591 622 690 734 Q702 753 679 746 Q543 698 394 472",
    shade(515, 607, 583, 542, "#c2ffdd", "#3fae9b", "#145963", "#0e313b"));
  for (const [r, color] of [[17, "#6accad"], [14, "#041016"], [4, "#fff"]] as const) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(r === 4 ? 222 : 226, r === 4 ? 412 : 417, r, 0, 2 * Math.PI);
    ctx.fill();
  }
  ctx.restore();

  const pixels = ctx.getImageData(0, 0, width, height).data;
  ctx.clearRect(0, 0, width, height);
  // A seeded screen avoids a jump between the still and animated versions.
  let seed = 61;
  const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 390000; i++) {
    const x = Math.floor(noise() * width);
    const y = Math.floor(noise() * height);
    const k = (x + y * width) * 4;
    if (pixels[k + 3] === 0) continue;
    const scattered = noise() < 0.12 + 0.24 * (x / width);
    const drift = scattered ? noise() ** 2 * 135 : 0;
    const size = 1 + noise() * 1.8;
    // Remap the light study to a two-ink print on paper.
    const light = pixels[k + 1] / 255;
    ctx.fillStyle = `rgb(${9 + 69 * light ** 3} ${18 + 104 * light ** 2} ${60 + 195 * Math.sqrt(light)})`;
    ctx.globalAlpha = scattered ? 0.46 : 0.68 + noise() * 0.32;
    ctx.fillRect(x + drift, y + drift * (noise() - 0.66), size, size);
  }
  return plate;
}

export function MakoShark() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [paused, setPaused] = useState(false);
  const setMotion = useRef<(paused: boolean) => void>(() => {});
  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!ctx || !el) return;
    const plate = makeStudy();
    if (!plate) return;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let visible = false;
    let stopped = false;
    let time = 0;
    let last = 0;

    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      // Currents peel off the tail and curl back beneath the belly.
      ctx.fillStyle = "#2442dc";
      for (let i = 1; i <= 3400; i++) {
        const u = (i * 0.618034 + time * 0.045) % 1;
        const angle = u * 5.5 + 0.13 * Math.sin(time + i * 8);
        const spread = Math.sin(i * 0.2) * 40 + 126 * Math.cos(i * 3) ** 5;
        const x = 568 + (434 + spread) * Math.sin(angle);
        const y = 460 + (291 + spread) * Math.cos(angle) - (x - 568) * 0.22;
        ctx.globalAlpha = (0.18 + 0.16 * Math.cos(i)) * Math.sin(u * Math.PI);
        ctx.fillRect(x, y, i % 4 + 1, i % 3 + 1);
      }
      ctx.globalAlpha = 1;
      for (let x = 0; x < width; x += 4) {
        const t = x / width;
        const ripple = Math.sin(time * 1.8 - 6 * t) * (4 + 42 * t ** 3);
        const y = Math.round(12 * Math.sin(time) + ripple);
        ctx.drawImage(plate, x, 0, 4, height, x, y, 4, height);
      }
    };
    function tick(now: number) {
      if (now - last >= 1000 / 30) {
        time += Math.min(60, now - last) / 1000;
        last = now;
        draw();
      }
      frame = requestAnimationFrame(tick);
    }
    function sync() {
      cancelAnimationFrame(frame);
      if (visible && !document.hidden && !motion.matches && !stopped) {
        frame = requestAnimationFrame(tick);
      }
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    draw();
    observer.observe(el);
    motion.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    setMotion.current = (value) => {
      stopped = value;
      sync();
    };
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      motion.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);

  return (
    <div className="mk-art">
      <canvas ref={canvas} width={width} height={height} aria-hidden="true" />
      <button className="mk-motion mk-glass" aria-label={paused ? "Play animation" : "Pause animation"}
        onClick={() => {
          setMotion.current(!paused);
          setPaused(!paused);
        }}>
        {paused ? <PixelIcon name="play" size={16} /> : <span aria-hidden="true" />}
      </button>
    </div>
  );
}
