import { useState, useEffect } from 'react';
import { Sparkles, Check, X } from 'lucide-react';
import GuideAvatar from '../GuideAvatar';

export default function MiniChallengeBlock({ block, guide, answered, onAnswer }) {
  const [selected, setSelected] = useState(null);
  const [submitted, setSubmitted] = useState(answered !== undefined);
  const [isCorrect, setIsCorrect] = useState(answered === true);

  useEffect(() => {
    if (answered !== undefined) {
      setSubmitted(true);
      setIsCorrect(answered === true);
    }
  }, [answered]);

  const handleSubmit = () => {
    if (selected === null) return;
    const correct = selected === block.answer;
    setIsCorrect(correct);
    setSubmitted(true);
    onAnswer?.(correct);
  };

  const handleRetry = () => {
    setSelected(null);
    setSubmitted(false);
  };

  return (
    <div className={`am-block am-mini-challenge ${submitted ? (isCorrect ? 'is-correct' : 'is-wrong') : ''}`}>
      <div className="am-mini-header">
        <div className="am-mini-icon-wrap">
          <Sparkles size={14} />
        </div>
        <span className="am-mini-label">{guide?.name || '向导'} 考考你</span>
      </div>

      <p className="am-mini-prompt">{block.prompt}</p>

      <ul className="am-mini-options">
        {block.options.map((opt, i) => {
          const isThis = selected === i;
          const isAnswer = block.answer === i;
          let state = '';
          if (submitted) {
            if (isAnswer) state = 'is-answer';
            else if (isThis) state = 'is-wrong-pick';
          } else if (isThis) {
            state = 'is-selected';
          }

          return (
            <li key={i} className={`am-mini-option ${state}`}>
              <button
                disabled={submitted}
                onClick={() => setSelected(i)}
                className="am-mini-option-btn"
              >
                <span className="am-mini-option-marker">
                  {String.fromCharCode(65 + i)}
                </span>
                <span className="am-mini-option-text">{opt}</span>
                {submitted && isAnswer && <Check size={16} className="am-mini-option-icon" />}
                {submitted && isThis && !isAnswer && <X size={16} className="am-mini-option-icon" />}
              </button>
            </li>
          );
        })}
      </ul>

      {!submitted && (
        <button
          className="am-mini-submit"
          disabled={selected === null}
          onClick={handleSubmit}
        >
          提交
        </button>
      )}

      {submitted && (
        <div className={`am-mini-feedback ${isCorrect ? 'is-correct' : 'is-wrong'}`}>
          <div className="am-mini-feedback-avatar">
            <GuideAvatar guide={guide} size={36} />
          </div>
          <div className="am-mini-feedback-body">
            <div className="am-mini-feedback-head">
              {isCorrect ? (
                <><Check size={14} /><span>答对了！+10 XP</span></>
              ) : (
                <><X size={14} /><span>再想想？</span></>
              )}
            </div>
            <p>{isCorrect ? block.feedbackCorrect : block.feedbackWrong}</p>
            {!isCorrect && (
              <button className="am-mini-retry" onClick={handleRetry}>
                再答一次
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
