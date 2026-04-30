// 演示模式的预加载数据 - 使用虚构的 SimpleNet 项目作为示例
export const DEMO_REPO = {
  id: 'demo-simplenet',
  name: 'SimpleNet',
  full_name: 'demo/SimpleNet',
  description: '一个简单的神经网络入门示例，适合初学者学习深度学习基础概念',
  stargazers_count: 2580,
  language: 'Python',
  owner: { login: 'demo' },
  updated_at: new Date().toISOString(),
};

export const DEMO_REPO_DATA = {
  defaultBranch: 'main',
  coreFiles: ['model.py', 'train.py', 'data.py'],
  allFiles: [
    'model.py',
    'train.py',
    'data.py',
    'config.py',
    'utils.py',
    'README.md',
  ],
  coreContents: [
    {
      path: 'model.py',
      content: `import torch
import torch.nn as nn

class SimpleNet(nn.Module):
    """简单的三层全连接神经网络"""
    
    def __init__(self, input_size, hidden_size, num_classes):
        super(SimpleNet, self).__init__()
        
        # 第一层：输入层到隐藏层
        self.fc1 = nn.Linear(input_size, hidden_size)
        self.relu = nn.ReLU()
        
        # 第二层：隐藏层到隐藏层
        self.fc2 = nn.Linear(hidden_size, hidden_size)
        
        # 第三层：隐藏层到输出层
        self.fc3 = nn.Linear(hidden_size, num_classes)
    
    def forward(self, x):
        # 展平输入
        x = x.view(x.size(0), -1)
        
        # 前向传播
        out = self.fc1(x)
        out = self.relu(out)
        out = self.fc2(out)
        out = self.relu(out)
        out = self.fc3(out)
        
        return out


def create_model(input_size=784, hidden_size=128, num_classes=10):
    """创建模型的工厂函数"""
    model = SimpleNet(input_size, hidden_size, num_classes)
    return model
`
    },
    {
      path: 'train.py',
      content: `import torch
import torch.nn as nn
import torch.optim as optim
from model import create_model
from data import get_data_loaders

def train_epoch(model, train_loader, criterion, optimizer, device):
    """训练一个 epoch"""
    model.train()
    total_loss = 0
    correct = 0
    total = 0
    
    for data, target in train_loader:
        data, target = data.to(device), target.to(device)
        
        # 清零梯度
        optimizer.zero_grad()
        
        # 前向传播
        output = model(data)
        loss = criterion(output, target)
        
        # 反向传播
        loss.backward()
        optimizer.step()
        
        # 统计
        total_loss += loss.item()
        _, predicted = output.max(1)
        total += target.size(0)
        correct += predicted.eq(target).sum().item()
    
    accuracy = 100. * correct / total
    avg_loss = total_loss / len(train_loader)
    return avg_loss, accuracy


def evaluate(model, test_loader, criterion, device):
    """评估模型"""
    model.eval()
    total_loss = 0
    correct = 0
    total = 0
    
    with torch.no_grad():
        for data, target in test_loader:
            data, target = data.to(device), target.to(device)
            output = model(data)
            loss = criterion(output, target)
            
            total_loss += loss.item()
            _, predicted = output.max(1)
            total += target.size(0)
            correct += predicted.eq(target).sum().item()
    
    accuracy = 100. * correct / total
    avg_loss = total_loss / len(test_loader)
    return avg_loss, accuracy


def main():
    # 设置设备
    device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    
    # 超参数
    epochs = 10
    learning_rate = 0.001
    
    # 加载数据
    train_loader, test_loader = get_data_loaders(batch_size=64)
    
    # 创建模型
    model = create_model().to(device)
    
    # 损失函数和优化器
    criterion = nn.CrossEntropyLoss()
    optimizer = optim.Adam(model.parameters(), lr=learning_rate)
    
    # 训练循环
    for epoch in range(epochs):
        train_loss, train_acc = train_epoch(
            model, train_loader, criterion, optimizer, device
        )
        test_loss, test_acc = evaluate(model, test_loader, criterion, device)
        
        print(f'Epoch {epoch+1}/{epochs}')
        print(f'  Train Loss: {train_loss:.4f}, Acc: {train_acc:.2f}%')
        print(f'  Test Loss: {test_loss:.4f}, Acc: {test_acc:.2f}%')
    
    # 保存模型
    torch.save(model.state_dict(), 'model.pth')
    print('模型已保存!')


if __name__ == '__main__':
    main()
`
    },
    {
      path: 'data.py',
      content: `import torch
from torch.utils.data import DataLoader
from torchvision import datasets, transforms

def get_transforms():
    """获取数据预处理变换"""
    transform = transforms.Compose([
        transforms.ToTensor(),
        transforms.Normalize((0.1307,), (0.3081,))
    ])
    return transform


def get_data_loaders(batch_size=64, data_dir='./data'):
    """获取训练和测试数据加载器"""
    transform = get_transforms()
    
    # 下载并加载 MNIST 数据集
    train_dataset = datasets.MNIST(
        root=data_dir,
        train=True,
        download=True,
        transform=transform
    )
    
    test_dataset = datasets.MNIST(
        root=data_dir,
        train=False,
        download=True,
        transform=transform
    )
    
    # 创建数据加载器
    train_loader = DataLoader(
        train_dataset,
        batch_size=batch_size,
        shuffle=True
    )
    
    test_loader = DataLoader(
        test_dataset,
        batch_size=batch_size,
        shuffle=False
    )
    
    return train_loader, test_loader
`
    }
  ]
};

// 第一个文件的 AI 解读结果（预先生成好的）
export const DEMO_EXPLANATION = {
  'model.py': {
    summary: '这是一个简单的三层全连接神经网络，用于图像分类任务。包含输入层、隐藏层和输出层，使用 ReLU 激活函数。',
    blocks: [
      {
        title: '导入依赖',
        description: '导入 PyTorch 核心模块：torch 是基础张量库，nn 提供神经网络层',
        startLine: 1,
        endLine: 2,
        comments: [
          { line: 1, comment: 'PyTorch 核心库，提供张量操作' },
          { line: 2, comment: '神经网络模块，包含各种层和损失函数' }
        ]
      },
      {
        title: 'SimpleNet 网络定义',
        description: '定义一个简单的三层全连接网络。全连接层（Linear）将输入的每个神经元与输出的每个神经元相连。ReLU 激活函数引入非线性，让网络能学习复杂模式。',
        startLine: 4,
        endLine: 31,
        comments: [
          { line: 10, comment: '全连接层：input_size -> hidden_size' },
          { line: 11, comment: 'ReLU 激活函数：max(0, x)' },
          { line: 14, comment: '第二个全连接层' },
          { line: 17, comment: '输出层：hidden_size -> num_classes' },
          { line: 21, comment: '将输入展平为一维向量' },
          { line: 24, comment: '第一层 + 激活' },
          { line: 26, comment: '第二层 + 激活' },
          { line: 28, comment: '输出层，不加激活（交叉熵损失会处理）' }
        ]
      },
      {
        title: '模型工厂函数',
        description: '提供便捷的模型创建接口，使用默认参数适配 MNIST 数据集（28x28=784 像素，10 个数字类别）',
        startLine: 32,
        endLine: 37,
        comments: [
          { line: 34, comment: '784=28*28 是 MNIST 图片大小，10 是数字 0-9' }
        ]
      }
    ]
  }
};

// 第一个文件的前置知识（预先生成好的）
export const DEMO_PREREQUISITES = {
  'model.py': [
    {
      category: 'concept',
      title: '神经网络基础',
      description: '神经网络是一种模仿人脑结构的机器学习模型，由多层神经元组成。每个神经元接收输入，进行加权求和，然后通过激活函数输出结果。',
      code: `# 单个神经元的计算过程
import numpy as np

# 输入
x = np.array([1.0, 2.0, 3.0])
# 权重
w = np.array([0.5, -0.5, 0.2])
# 偏置
b = 0.1

# 加权求和
z = np.dot(x, w) + b
print(f"加权求和: {z}")

# ReLU 激活
output = max(0, z)
print(f"ReLU 输出: {output}")`,
      codeLanguage: 'python',
      runnable: true
    },
    {
      category: 'api',
      title: 'nn.Linear - 全连接层',
      description: 'PyTorch 中的全连接层，实现 y = xW^T + b 的线性变换。参数 in_features 是输入维度，out_features 是输出维度。',
      code: `import torch
import torch.nn as nn

# 创建一个全连接层：输入 4 维，输出 3 维
linear = nn.Linear(in_features=4, out_features=3)

# 查看权重和偏置的形状
print(f"权重形状: {linear.weight.shape}")  # [3, 4]
print(f"偏置形状: {linear.bias.shape}")    # [3]

# 前向传播
x = torch.randn(2, 4)  # batch_size=2, features=4
y = linear(x)
print(f"输入形状: {x.shape}")   # [2, 4]
print(f"输出形状: {y.shape}")   # [2, 3]`,
      codeLanguage: 'python',
      runnable: true
    },
    {
      category: 'math',
      title: 'ReLU 激活函数',
      description: 'ReLU (Rectified Linear Unit) 是最常用的激活函数，公式为 f(x) = max(0, x)。它解决了 Sigmoid 的梯度消失问题，计算简单高效。',
      code: `import numpy as np

def relu(x):
    """ReLU 激活函数"""
    return np.maximum(0, x)

# 测试
x = np.array([-2, -1, 0, 1, 2])
y = relu(x)
print(f"输入: {x}")
print(f"ReLU 输出: {y}")  # [0, 0, 0, 1, 2]`,
      codeLanguage: 'python',
      runnable: true
    },
    {
      category: 'concept',
      title: '前向传播',
      description: '前向传播是数据从输入层经过各隐藏层到达输出层的过程。每一层对输入进行线性变换和非线性激活，最终得到预测结果。',
      code: null,
      runnable: false
    }
  ]
};

// 演示模式的题目数据
export const DEMO_QUIZ_DATA = {
  summary: 'SimpleNet 是一个入门级的神经网络项目，展示了如何用 PyTorch 构建、训练和评估一个简单的全连接网络，适合初学者理解深度学习基础。',
  fileOverview: [
    { path: 'model.py', description: '神经网络模型定义，包含三层全连接网络' },
    { path: 'train.py', description: '训练脚本，包含训练循环和模型评估' },
    { path: 'data.py', description: '数据加载，处理 MNIST 数据集' }
  ],
  chapters: [
    {
      title: '神经网络基础',
      relatedFiles: ['model.py'],
      questions: [
        {
          type: 'choice',
          question: 'nn.Linear(784, 128) 表示什么？',
          options: [
            'A. 创建一个有 784 个神经元的层',
            'B. 创建一个输入 784 维、输出 128 维的全连接层',
            'C. 创建 784 个大小为 128 的张量',
            'D. 将输入缩放 784/128 倍'
          ],
          answer: 1,
          explanation: 'nn.Linear(in_features, out_features) 创建一个全连接层，将 in_features 维的输入映射到 out_features 维的输出。这里是将 784 维（28x28 图片展平）映射到 128 维。'
        },
        {
          type: 'truefalse',
          question: 'ReLU 激活函数的作用是将所有负数变为 0，正数保持不变。',
          answer: true,
          explanation: 'ReLU(x) = max(0, x)，当 x < 0 时输出 0，当 x >= 0 时输出 x 本身。这是最常用的激活函数之一。'
        },
        {
          type: 'fillblank',
          question: '在 PyTorch 中，x.view(x.size(0), -1) 的作用是将张量____。',
          answer: '展平',
          explanation: 'view() 用于改变张量形状。x.size(0) 保持 batch 维度不变，-1 表示自动计算剩余维度，效果是将每个样本展平为一维向量。'
        }
      ]
    },
    {
      title: '训练流程',
      relatedFiles: ['train.py'],
      questions: [
        {
          type: 'choice',
          question: '在训练循环中，optimizer.zero_grad() 的作用是？',
          options: [
            'A. 将模型参数归零',
            'B. 清除之前累积的梯度',
            'C. 重置学习率',
            'D. 清空训练数据'
          ],
          answer: 1,
          explanation: 'PyTorch 默认会累积梯度，所以每次反向传播前需要调用 zero_grad() 清除之前的梯度，否则梯度会不断累加导致错误的更新。'
        },
        {
          type: 'choice',
          question: '以下哪个是正确的训练步骤顺序？',
          options: [
            'A. 前向传播 → 清零梯度 → 反向传播 → 更新参数',
            'B. 清零梯度 → 前向传播 → 反向传播 → 更新参数',
            'C. 反向传播 → 前向传播 → 清零梯度 → 更新参数',
            'D. 更新参数 → 前向传播 → 反向传播 → 清零梯度'
          ],
          answer: 1,
          explanation: '正确顺序：1) zero_grad() 清零梯度 2) forward 前向传播得到输出 3) backward() 反向传播计算梯度 4) step() 更新参数'
        },
        {
          type: 'truefalse',
          question: '在评估模型时使用 torch.no_grad() 可以节省内存并加速计算。',
          answer: true,
          explanation: '评估时不需要计算梯度，torch.no_grad() 会禁用梯度计算，减少内存占用并提高计算速度。这是一个重要的最佳实践。'
        }
      ]
    },
    {
      title: '数据处理',
      relatedFiles: ['data.py'],
      questions: [
        {
          type: 'choice',
          question: 'transforms.Normalize((0.1307,), (0.3081,)) 的作用是？',
          options: [
            'A. 将图片缩放到指定大小',
            'B. 对图片进行标准化处理',
            'C. 将图片转换为张量',
            'D. 对图片进行数据增强'
          ],
          answer: 1,
          explanation: 'Normalize 对数据进行标准化：output = (input - mean) / std。0.1307 和 0.3081 分别是 MNIST 数据集的均值和标准差，标准化后数据分布更适合训练。'
        },
        {
          type: 'fillblank',
          question: 'DataLoader 中 shuffle=True 表示每个 epoch 会____数据顺序。',
          answer: '打乱',
          explanation: 'shuffle=True 会在每个 epoch 开始时随机打乱数据顺序，这有助于模型更好地泛化，避免学习到数据的顺序信息。'
        }
      ]
    }
  ]
};

// 演示模式的文件全景图数据
export const DEMO_FILE_OVERVIEW = {
  allPyFiles: ['model.py', 'train.py', 'data.py', 'config.py', 'utils.py'],
  coreFiles: ['model.py', 'train.py', 'data.py'],
  dependencies: {
    'train.py': ['model.py', 'data.py', 'config.py', 'utils.py'],
    'model.py': [],
    'data.py': ['config.py'],
    'config.py': [],
    'utils.py': [],
  },
  descriptions: [
    { path: 'model.py', desc: '神经网络模型定义，包含三层全连接网络 SimpleNet' },
    { path: 'train.py', desc: '训练脚本，包含训练循环、验证和模型保存' },
    { path: 'data.py', desc: '数据加载与预处理，处理 MNIST 数据集' },
    { path: 'config.py', desc: '项目配置参数，如学习率、batch size 等' },
    { path: 'utils.py', desc: '工具函数，包含日志记录和可视化辅助' },
  ],
  loading: false,
};
