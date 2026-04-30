import { Quote } from 'lucide-react';
import GuideAvatar from '../GuideAvatar';

export default function AnalogyBlock({ block, guide }) {
  return (
    <figure className="am-block am-analogy-block">
      <div className="am-analogy-icon">
        <span className="am-analogy-emoji">{block.icon || '💡'}</span>
      </div>
      <div className="am-analogy-content">
        <div className="am-analogy-header">
          <Quote size={14} />
          <span>{guide?.name || '向导'} 的比喻</span>
        </div>
        <h4 className="am-analogy-heading">{block.heading}</h4>
        <p className="am-analogy-body">{block.body}</p>
      </div>
      <div className="am-analogy-avatar-mini">
        <GuideAvatar guide={guide} size={36} />
      </div>
    </figure>
  );
}
