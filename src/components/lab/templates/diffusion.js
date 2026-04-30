import DiffusionLab from '../DiffusionLab';

export default {
  id: 'diffusion-2d',
  name: '2D 扩散模型',
  icon: '✨',
  difficulty: 'medium',
  tagline: '看纯噪声一步步"想起"一个形状',
  heroTitle: '扩散模型在想什么',
  heroDesc: '在一张 2D 平面上复刻扩散模型的核心：给一个形状反复加噪声，训练一个小网络学会"这步加的是多少噪声"，然后反过来从纯噪声出发，一步步把形状"想"回来。',
  matchKeywords: [
    'diffusion', 'ddpm', 'ddim', 'score matching', 'score-based',
    'stable diffusion', 'unet', 'noise', 'denoise', 'generative',
    'flow matching', 'consistency model',
  ],
  component: DiffusionLab,
};
