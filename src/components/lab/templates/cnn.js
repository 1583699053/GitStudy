import TinyCnnLab from '../TinyCnnLab';

export default {
  id: 'tiny-cnn',
  name: '小型 CNN 图像分类',
  icon: '🖼️',
  difficulty: 'medium',
  tagline: '看卷积核是怎么"学会看图"的',
  heroTitle: 'CNN 的每个卷积核都在"找"一种图案',
  heroDesc: '三种合成图形（圆 / 方 / 三角），两层卷积 + 池化，训练一会儿就能看到每个卷积核学到了什么——有的亮给斜线、有的亮给直角、有的亮给弧线。调通道数、kernel、学习率，看特征图怎么变。',
  matchKeywords: [
    'cnn', 'convolutional', 'conv2d', 'resnet', 'vgg', 'alexnet', 'mobilenet',
    'efficientnet', 'densenet', 'inception', 'lenet',
    'image classification', 'image recognition', 'vision',
    'mnist', 'cifar', 'imagenet', 'object detection', 'yolo', 'feature map',
  ],
  component: TinyCnnLab,
};
