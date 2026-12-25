"use client";

import { useEffect, useRef } from "react";
import { orbFragment, orbVertex } from "@/lib/abbey-app/orb-shader";
import type { PersonaId } from "@/lib/abbey-app/personas";

type Color = readonly [number, number, number];
type Look = { deep: Color; body: Color; light: Color };
export type Mood = "resting" | "listening" | "thinking";

const energies: Record<Mood, number> = { resting: 0.2, listening: 0.45, thinking: 1 };

const mixed = (from: Color, to: Color, by: number): Color => [
  from[0] + (to[0] - from[0]) * by,
  from[1] + (to[1] - from[1]) * by,
  from[2] + (to[2] - from[2]) * by,
];
const tinted = (body: Color): Look => ({
  deep: mixed(body, [0, 0, 0], 0.62),
  body,
  light: mixed(body, [1, 1, 1], 0.6),
});

/** Abbey has her own indigo, violet and cyan. The others are drawn in their one color. */
const looks: Record<PersonaId, Look> = {
  abbey: { deep: [0.13, 0.12, 0.55], body: [0.62, 0.36, 1], light: [0.45, 0.93, 1] },
  aviva: tinted([0.659, 0.333, 0.969]),
  abi: tinted([0.133, 0.827, 0.933]),
};

function program(gl: WebGLRenderingContext) {
  const made = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, orbVertex],
    [gl.FRAGMENT_SHADER, orbFragment],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return null;
    gl.attachShader(made, shader);
  }
  gl.linkProgram(made);
  return gl.getProgramParameter(made, gl.LINK_STATUS) ? made : null;
}

/** Abbey as a living sphere. Without WebGL, or before it starts, a drawn one stays in its place. */
export function Orb({ persona, mood }: { persona: PersonaId; mood: Mood }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const wanted = useRef({ persona, mood });
  const redraw = useRef<() => void>(() => {});

  useEffect(() => {
    wanted.current = { persona, mood };
    redraw.current();
  }, [persona, mood]);

  useEffect(() => {
    const element = canvas.current;
    const gl = element?.getContext("webgl", {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
    });
    if (!element || !gl) return;
    const made = program(gl);
    if (!made) return;

    gl.useProgram(made);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const corner = gl.getAttribLocation(made, "corner");
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
    const at = Object.fromEntries(
      ["side", "t", "energy", "turn", "deep", "body", "light"].map((name) => [
        name,
        gl.getUniformLocation(made, name),
      ]),
    );

    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    // Not at zero, where the clouds are at their plainest.
    let time = 11,
      energy = 0.2,
      turn = 0,
      last = 0,
      frame = 0;
    let now = looks[wanted.current.persona];

    const draw = () => {
      const side = Math.round(element.clientWidth * Math.min(window.devicePixelRatio || 1, 2));
      if (!side) return;
      if (element.width !== side) element.width = element.height = side;
      gl.viewport(0, 0, side, side);
      gl.uniform1f(at.side!, side);
      gl.uniform1f(at.t!, time);
      gl.uniform1f(at.energy!, energy);
      gl.uniform1f(at.turn!, turn);
      gl.uniform3fv(at.deep!, now.deep);
      gl.uniform3fv(at.body!, now.body);
      gl.uniform3fv(at.light!, now.light);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      element.dataset.ready = "";
    };

    const step = (stamp: number) => {
      frame = requestAnimationFrame(step);
      // Its page is put away, or it was drawn a moment ago.
      if (!element.clientWidth || stamp - last < 24) return;
      const passed = Math.min((stamp - last) / 1000, 0.1);
      last = stamp;
      const { persona: who, mood: how } = wanted.current;
      const near = (speed: number) => 1 - Math.exp(-passed * speed);
      energy += (energies[how] - energy) * near(3);
      turn += ((how === "thinking" ? 1 : 0) - turn) * near(4);
      const goal = looks[who],
        by = near(5);
      now = {
        deep: mixed(now.deep, goal.deep, by),
        body: mixed(now.body, goal.body, by),
        light: mixed(now.light, goal.light, by),
      };
      time += passed * (0.5 + 1.5 * energy);
      draw();
    };

    const still = () => {
      now = looks[wanted.current.persona];
      energy = energies[wanted.current.mood];
      draw();
    };

    const start = () => {
      cancelAnimationFrame(frame);
      redraw.current = calm.matches ? still : () => {};
      if (calm.matches) still();
      else frame = requestAnimationFrame(step);
    };

    start();
    calm.addEventListener("change", start);
    // A held picture still has to be drawn once its page is shown, and again at a new size.
    const sizes = new ResizeObserver(() => redraw.current());
    sizes.observe(element);
    return () => {
      cancelAnimationFrame(frame);
      calm.removeEventListener("change", start);
      sizes.disconnect();
      redraw.current = () => {};
    };
  }, []);

  return (
    <span className="orb" data-persona={persona} data-mood={mood} aria-hidden="true">
      <canvas ref={canvas} />
    </span>
  );
}
