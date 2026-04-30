// Toy 数据集生成，保持纯函数，不依赖 tf.js

// 生成 make_moons 式的二维半月数据。
// 类 0：上半月 [cos(t), sin(t)], t ∈ [0, π]
// 类 1：下半月 [1 - cos(t), 0.5 - sin(t)], t ∈ [0, π]
// 每个点加一点高斯噪声，seed 保持训练/重训数据一致
export function generateMoons({ nPerClass = 120, noise = 0.15, seed = 42 } = {}) {
  const rand = mulberry32(seed);
  const gauss = () => {
    const u = 1 - rand();
    const v = rand();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };

  const xs = [];
  const labels = [];

  for (let i = 0; i < nPerClass; i++) {
    const t = (i / (nPerClass - 1)) * Math.PI;
    xs.push([
      Math.cos(t) + gauss() * noise,
      Math.sin(t) + gauss() * noise,
    ]);
    labels.push(0);
  }
  for (let i = 0; i < nPerClass; i++) {
    const t = (i / (nPerClass - 1)) * Math.PI;
    xs.push([
      1 - Math.cos(t) + gauss() * noise,
      0.5 - Math.sin(t) + gauss() * noise,
    ]);
    labels.push(1);
  }

  const indices = xs.map((_, i) => i);
  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  const shuffledXs = indices.map(i => xs[i]);
  const shuffledLabels = indices.map(i => labels[i]);

  const ysOneHot = shuffledLabels.map(l => (l === 0 ? [1, 0] : [0, 1]));

  return { xs: shuffledXs, ys: ysOneHot, labels: shuffledLabels };
}

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const PLOT_BOUNDS = { xmin: -1.8, xmax: 2.8, ymin: -1.6, ymax: 1.6 };
