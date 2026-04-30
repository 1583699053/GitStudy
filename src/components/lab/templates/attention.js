import AttentionLab from '../AttentionLab';

export default {
  id: 'attention',
  name: 'Self-Attention 可视化',
  icon: '🧠',
  difficulty: 'hard',
  tagline: '看 Transformer 每个 token 学会"往哪看"',
  heroTitle: '注意力矩阵是怎么长出来的',
  heroDesc: '给模型一个简单任务：把一句话倒过来。在学习过程中，看它的注意力矩阵怎么从一团乱慢慢学出"每个位置看对面位置"的斜线——这就是 Transformer 的核心数学。',
  matchKeywords: [
    'transformer', 'attention', 'self-attention', 'self attention',
    'multi-head', 'multi head', 'bert', 'gpt', 'llama', 'nlp',
    'encoder', 'decoder', 'embedding', 'tokenizer', 'qkv',
    'sequence to sequence', 'seq2seq', 'language model', 'llm',
  ],
  component: AttentionLab,
};
