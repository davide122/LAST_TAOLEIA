import { describe, expect, it } from "vitest";
import { displace, LANDMARKS, MESH, POSES, RIG_BOX, seamY } from "./mouthRig";

describe("mouth rig", () => {
  it("leaves the face untouched at rest", () => {
    expect(displace(340, 275, POSES.rest!)).toEqual({ x: 340, y: 275 });
  });

  it("never moves the edges of the mesh, so the patch melts into the face", () => {
    const pose = POSES.a!;
    const edges: [number, number][] = [];
    for (const x of MESH.cols) {
      edges.push([x, seamY(x) + MESH.rows[0]!], [x, seamY(x) + MESH.rows.at(-1)!]);
    }
    for (const r of MESH.rows) edges.push([MESH.cols[0]!, seamY(MESH.cols[0]!) + r], [MESH.cols.at(-1)!, seamY(MESH.cols.at(-1)!) + r]);
    for (const [x, y] of edges) {
      const d = displace(x, y, pose);
      expect(Math.abs(d.x - x)).toBeLessThan(0.05);
      expect(Math.abs(d.y - y)).toBeLessThan(0.05);
    }
  });

  it("opens the lips by about the jaw drop for an A, less for an I", () => {
    const gap = (pose: (typeof POSES)[string]) => {
      const x = (LANDMARKS.left.x + LANDMARKS.right.x) / 2;
      return displace(x, seamY(x) + 1.2, pose).y - displace(x, seamY(x) - 1.2, pose).y - 2.4;
    };
    expect(gap(POSES.a!)).toBeGreaterThan(7);
    expect(gap(POSES.i!)).toBeLessThan(gap(POSES.e!));
    expect(gap(POSES.mbp!)).toBeCloseTo(0);
  });

  it("brings the corners in for O and U and out for E and I", () => {
    const corner = (pose: (typeof POSES)[string]) => displace(LANDMARKS.right.x, LANDMARKS.right.y, pose).x;
    expect(corner(POSES.o!)).toBeLessThan(LANDMARKS.right.x);
    expect(corner(POSES.u!)).toBeLessThan(corner(POSES.o!));
    expect(corner(POSES.i!)).toBeGreaterThan(LANDMARKS.right.x);
  });

  it("keeps the mesh inside the rig box", () => {
    expect(MESH.cols[0]).toBeGreaterThanOrEqual(RIG_BOX.x);
    expect(MESH.cols.at(-1)).toBeLessThanOrEqual(RIG_BOX.x + RIG_BOX.w);
  });
});

describe("drawMouth on a high-resolution rest image", () => {
  it("samples source pixels scaled by the image size, drawing in 720 units", async () => {
    const { drawMouth } = await import("./mouthRig");
    const calls: number[][] = [];
    const ctx = new Proxy({}, {
      get: (_t, key) => key === "drawImage" ? (_img: unknown, ...args: number[]) => calls.push(args) : () => ({ addColorStop: () => {} }),
    }) as unknown as CanvasRenderingContext2D;
    drawMouth(ctx, { naturalWidth: 1440 } as HTMLImageElement, { open: 1, width: 1 });
    expect(calls.length).toBeGreaterThan(0);
    for (const [sx, sy, sw, sh, dx, dy, dw, dh] of calls) {
      expect([sx, sy, sw, sh]).toEqual([dx! * 2, dy! * 2, dw! * 2, dh! * 2]);
    }
  });
});
