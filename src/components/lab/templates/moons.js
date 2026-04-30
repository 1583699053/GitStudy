import MoonsLab from '../MoonsLab';

export default {
  id: 'mlp-classification',
  name: '半月形分类',
  icon: '🌓',
  difficulty: 'easy',
  tagline: '从最简单的分类问题开始理解神经网络',
  heroTitle: '把"非线性可分"问题跑给你看',
  heroDesc: '两个互相缠绕的半月形是机器学习里经典的"一条直线分不开"的场景。调模型结构、激活函数、学习率、噪声，看损失曲线和决策边界怎么变。',
  matchKeywords: [
    'mlp', 'fully connected', 'dense', 'classifier', 'classification',
    'binary', 'softmax', 'logistic', 'perceptron',
  ],
  component: MoonsLab,
};
