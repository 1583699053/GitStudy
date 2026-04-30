import { useState } from 'react';
import { Trophy, Check, X, Sparkles } from 'lucide-react';

export default function FinalChallengeBlock({ finalChallenge, nextHook, previousAnswers, alreadyPassed, guide, onSubmit, hasNext }) {
  const { questions, passThreshold, badge } = finalChallenge;
  const [started, setStarted] = useState(alreadyPassed);
  const [answers, setAnswers] = useState(previousAnswers && previousAnswers.length === questions.length ? previousAnswers : Array(questions.length).fill(null));
  const [submitted, setSubmitted] = useState(alreadyPassed);

  const correctCount = submitted
    ? answers.reduce((s, a, i) => s + (a === questions[i].answer ? 1 : 0), 0)
    : 0;
  const passed = submitted && correctCount >= passThreshold;

  const canSubmit = answers.every(a => a !== null);

  const handleSelect = (qIdx, optIdx) => {
    if (submitted) return;
    const next = [...answers];
    next[qIdx] = optIdx;
    setAnswers(next);
  };

  const handleSubmit = () => {
    if (!canSubmit) return;
    setSubmitted(true);
    const correct = answers.reduce((s, a, i) => s + (a === questions[i].answer ? 1 : 0), 0);
    onSubmit?.(answers, correct);
  };

  const handleRetry = () => {
    setAnswers(Array(questions.length).fill(null));
    setSubmitted(false);
  };

  if (!started) {
    return (
      <section className="am-final-challenge am-final-challenge-intro">
        <div className="am-final-intro-icon">
          <Trophy size={32} />
        </div>
        <h3 className="am-final-intro-title">章末通关挑战</h3>
        <p className="am-final-intro-desc">
          答对 {passThreshold} / {questions.length} 题即可解锁<strong>下一章</strong>，并获得徽章
          <span className="am-final-intro-badge-preview">
            <span>{badge.icon}</span>
            <em>「{badge.name}」</em>
          </span>
        </p>
        <button className="am-final-intro-start" onClick={() => setStarted(true)}>
          <Sparkles size={16} />
          <span>开始挑战</span>
        </button>
        {nextHook && !hasNext && (
          <p className="am-final-intro-hint">这是本书的最后一章，通关后将生成你的"完读证书"。</p>
        )}
      </section>
    );
  }

  return (
    <section className="am-final-challenge">
      <header className="am-final-header">
        <Trophy size={18} />
        <span>通关挑战</span>
        {submitted && (
          <span className={`am-final-badge ${passed ? 'is-passed' : 'is-failed'}`}>
            {correctCount} / {questions.length} 正确
          </span>
        )}
      </header>

      <ol className="am-final-questions">
        {questions.map((q, qIdx) => (
          <li key={qIdx} className="am-final-question">
            <div className="am-final-q-head">
              <span className="am-final-q-no">Q{qIdx + 1}</span>
              <p>{q.prompt}</p>
            </div>
            <ul className="am-final-q-options">
              {q.options.map((opt, optIdx) => {
                const isPicked = answers[qIdx] === optIdx;
                const isAnswer = q.answer === optIdx;
                let state = '';
                if (submitted) {
                  if (isAnswer) state = 'is-answer';
                  else if (isPicked) state = 'is-wrong-pick';
                } else if (isPicked) {
                  state = 'is-selected';
                }
                return (
                  <li key={optIdx} className={`am-final-q-option ${state}`}>
                    <button
                      disabled={submitted}
                      onClick={() => handleSelect(qIdx, optIdx)}
                    >
                      <span className="am-final-q-marker">{String.fromCharCode(65 + optIdx)}</span>
                      <span className="am-final-q-text">{opt}</span>
                      {submitted && isAnswer && <Check size={14} />}
                      {submitted && isPicked && !isAnswer && <X size={14} />}
                    </button>
                  </li>
                );
              })}
            </ul>
            {submitted && q.explanation && (
              <div className={`am-final-q-explain ${answers[qIdx] === q.answer ? 'is-correct' : 'is-wrong'}`}>
                {answers[qIdx] === q.answer ? '✓' : '✗'} {q.explanation}
              </div>
            )}
          </li>
        ))}
      </ol>

      {!submitted && (
        <div className="am-final-actions">
          <button
            className="am-final-submit"
            disabled={!canSubmit}
            onClick={handleSubmit}
          >
            提交答案
          </button>
          <span className="am-final-hint">完成 {answers.filter(a => a !== null).length} / {questions.length}</span>
        </div>
      )}

      {submitted && (
        <div className={`am-final-result ${passed ? 'is-passed' : 'is-failed'}`}>
          {passed ? (
            <div>
              <div className="am-final-result-title">
                恭喜通关！获得 <strong>+50 XP</strong> 和徽章 <strong>{badge.icon} 「{badge.name}」</strong>
              </div>
              {nextHook && (
                <p className="am-final-result-hook">{guide?.name || '向导'}：{nextHook}</p>
              )}
            </div>
          ) : (
            <div>
              <div className="am-final-result-title">
                差一点点。至少答对 {passThreshold} 题才能解锁下一章。
              </div>
              <button className="am-final-retry" onClick={handleRetry}>再来一次</button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
