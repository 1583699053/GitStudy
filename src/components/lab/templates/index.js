import moons from './moons';
import cnn from './cnn';
import diffusion from './diffusion';
import attention from './attention';

export const TEMPLATES = {
  [moons.id]: moons,
  [cnn.id]: cnn,
  [diffusion.id]: diffusion,
  [attention.id]: attention,
};

export const TEMPLATE_LIST = [moons, cnn, diffusion, attention];

export const DEFAULT_TEMPLATE_ID = moons.id;

export function getTemplate(id) {
  return TEMPLATES[id] || null;
}
