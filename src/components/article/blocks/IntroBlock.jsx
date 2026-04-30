import GuideAvatar from '../GuideAvatar';

export default function IntroBlock({ block, guide }) {
  return (
    <div className="am-block am-intro-block">
      <div className="am-intro-speaker">
        <GuideAvatar guide={guide} size={40} />
        <div className="am-intro-speaker-name">{block.speaker || guide?.name}</div>
      </div>
      <div className="am-intro-bubble">
        <p>{block.text || block.html}</p>
      </div>
    </div>
  );
}
