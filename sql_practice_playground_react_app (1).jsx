import React, { useEffect, useState, useRef } from "react";

// SQL Practice Playground
// Single-file React component (tailwind + shadcn/ui style classes assumed available)
// Features:
// - Multiple choice quizzes
// - Interactive SQL sandbox using sql.js (WebAssembly SQLite) to run queries against a sample DB
// - Speed-run timed game
// - Local leaderboard and progress saved to localStorage
// NOTE: This file is a self-contained UI component. To run it you need to install dependencies:
// npm i react react-dom sql.js @radix-ui/react-dialog lucide-react
// Tailwind + shadcn/ui assumed configured in your project.

// SAMPLE QUESTIONS (you can add more)
const SAMPLE_QUESTIONS = [
  {
    id: 1,
    q: "Which SQL statement is used to extract data from a database?",
    choices: ["GET", "OPEN", "SELECT", "EXTRACT"],
    answerIndex: 2,
    explanation: "SELECT is used to extract data from a database.",
  },
  {
    id: 2,
    q: "Which clause is used to filter records?",
    choices: ["WHERE", "ORDER BY", "GROUP BY", "HAVING"],
    answerIndex: 0,
    explanation: "WHERE filters rows before grouping/ordering.",
  },
  {
    id: 3,
    q: "What does JOIN do in SQL?",
    choices: [
      "Combines rows from two or more tables based on related columns",
      "Deletes rows from a table",
      "Modifies table columns",
      "Backs up the database",
    ],
    answerIndex: 0,
    explanation: "JOIN combines rows from tables.",
  },
];

// Sample SQL and schema for the interactive sandbox
const SAMPLE_SCHEMA_SQL = `
CREATE TABLE employees (id INTEGER PRIMARY KEY, name TEXT, dept TEXT, salary INTEGER);
INSERT INTO employees (name, dept, salary) VALUES
  ('Ava', 'Engineering', 95000),
  ('Liam', 'Engineering', 87000),
  ('Maya', 'Design', 77000),
  ('Noah', 'Marketing', 64000),
  ('Zoe', 'Sales', 72000);

CREATE TABLE projects (id INTEGER PRIMARY KEY, name TEXT, lead_id INTEGER);
INSERT INTO projects (name, lead_id) VALUES
  ('Apollo', 1),
  ('Hermes', 3),
  ('Orion', 2);
`;

export default function SQLPracticePlayground() {
  const [mode, setMode] = useState("learn"); // learn | sandbox | speedrun | leaderboard

  // Quiz state
  const [questions, setQuestions] = useState(SAMPLE_QUESTIONS);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selected, setSelected] = useState(null);
  const [score, setScore] = useState(0);
  const [showExplanation, setShowExplanation] = useState(false);

  // Speedrun state
  const [timeLeft, setTimeLeft] = useState(60);
  const [speedScore, setSpeedScore] = useState(0);
  const speedTimerRef = useRef(null);
  const [isRunning, setIsRunning] = useState(false);

  // SQL Sandbox state
  const [SQL, setSQL] = useState(null); // sql.js instance
  const [db, setDb] = useState(null);
  const [query, setQuery] = useState("SELECT * FROM employees;");
  const [queryResult, setQueryResult] = useState(null);
  const [queryError, setQueryError] = useState(null);

  // Leaderboard
  const [leaderboard, setLeaderboard] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("sql_play_leaderboard") || "[]");
    } catch (e) {
      return [];
    }
  });

  // Load sql.js lazily when sandbox opened
  useEffect(() => {
    let mounted = true;
    if (mode === "sandbox" && !SQL) {
      import("sql.js/dist/sql-wasm.js").then((mod) => {
        // sql-wasm.js exposes initSqlJs as default
        const initSqlJs = mod.default || mod.initSqlJs || window.initSqlJs;
        if (!initSqlJs) return;
        initSqlJs({ locateFile: (file) => file }).then((SQL_) => {
          if (!mounted) return;
          setSQL(SQL_);
          const db_ = new SQL_.Database();
          try {
            db_.run(SAMPLE_SCHEMA_SQL);
            setDb(db_);
          } catch (e) {
            console.error("Error initializing sample DB", e);
          }
        });
      }).catch((e) => {
        console.error("Failed to load sql.js", e);
      });
    }
    return () => (mounted = false);
  }, [mode, SQL]);

  // speedrun timer effect
  useEffect(() => {
    if (isRunning) {
      speedTimerRef.current = setInterval(() => {
        setTimeLeft((t) => {
          if (t <= 1) {
            clearInterval(speedTimerRef.current);
            setIsRunning(false);
            saveScoreToLeaderboard(speedScore);
            return 0;
          }
          return t - 1;
        });
      }, 1000);
    }
    return () => clearInterval(speedTimerRef.current);
  }, [isRunning, speedScore]);

  function startSpeedrun() {
    setSpeedScore(0);
    setTimeLeft(60);
    setIsRunning(true);
  }

  function answerQuestion(choiceIndex) {
    if (selected !== null) return; // already answered
    setSelected(choiceIndex);
    setShowExplanation(true);
    const q = questions[currentIndex];
    if (choiceIndex === q.answerIndex) setScore((s) => s + 1);
  }

  function nextQuestion() {
    setSelected(null);
    setShowExplanation(false);
    setCurrentIndex((i) => (i + 1) % questions.length);
  }

  function shuffleQuestions() {
    setQuestions((qs) => {
      const copy = qs.slice();
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    });
    setCurrentIndex(0);
    setScore(0);
  }

  function submitSpeedrunAnswer(choiceIndex) {
    const q = questions[currentIndex];
    if (choiceIndex === q.answerIndex) {
      setSpeedScore((s) => s + 1);
    }
    // move to next as quickly as possible
    setCurrentIndex((i) => (i + 1) % questions.length);
  }

  function runQuery() {
    if (!db) {
      setQueryError("Database is not ready yet.");
      return;
    }
    setQueryError(null);
    try {
      const res = db.exec(query); // array of results
      // convert to friendly rows: if multiple statements, we'll show all
      const friendly = res.map((r) => {
        const columns = r.columns;
        const values = r.values;
        const rows = values.map((vals) => {
          const obj = {};
          vals.forEach((v, idx) => (obj[columns[idx]] = v));
          return obj;
        });
        return { columns, rows };
      });
      setQueryResult(friendly);
    } catch (e) {
      setQueryResult(null);
      setQueryError(e.message || String(e));
    }
  }

  function saveScoreToLeaderboard(points) {
    const entry = { id: Date.now(), points, date: new Date().toISOString() };
    const next = [entry, ...leaderboard].slice(0, 20);
    setLeaderboard(next);
    localStorage.setItem("sql_play_leaderboard", JSON.stringify(next));
  }

  function resetProgress() {
    setScore(0);
    setCurrentIndex(0);
    setSelected(null);
    setShowExplanation(false);
    setSpeedScore(0);
    setTimeLeft(60);
    localStorage.removeItem("sql_play_progress");
    localStorage.removeItem("sql_play_leaderboard");
    setLeaderboard([]);
  }

  // Persist basic progress
  useEffect(() => {
    const data = { score, currentIndex, questions };
    localStorage.setItem("sql_play_progress", JSON.stringify(data));
  }, [score, currentIndex, questions]);

  // Simple UI components
  const NavButton = ({ children, active, onClick }) => (
    <button
      className={`px-3 py-2 rounded-lg font-semibold ${active ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-700"}`}
      onClick={onClick}
    >
      {children}
    </button>
  );

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white p-6">
      <div className="max-w-6xl mx-auto">
        <header className="flex items-center justify-between mb-6">
          <h1 className="text-3xl font-extrabold">SQL Practice Playground</h1>
          <div className="flex gap-2">
            <NavButton active={mode === "learn"} onClick={() => setMode("learn")}>Learn</NavButton>
            <NavButton active={mode === "sandbox"} onClick={() => setMode("sandbox")}>Sandbox</NavButton>
            <NavButton active={mode === "speedrun"} onClick={() => setMode("speedrun")}>Speed Run</NavButton>
            <NavButton active={mode === "leaderboard"} onClick={() => setMode("leaderboard")}>Leaderboard</NavButton>
          </div>
        </header>

        {mode === "learn" && (
          <main className="grid md:grid-cols-2 gap-6">
            <section className="p-4 bg-white rounded-2xl shadow">
              <h2 className="text-xl font-bold mb-2">Multiple Choice Practice</h2>
              <p className="text-sm text-slate-500 mb-4">Score: {score} / {questions.length}</p>

              <div className="space-y-4">
                <div className="p-4 border rounded-lg">
                  <div className="mb-2 font-semibold">Q: {questions[currentIndex].q}</div>
                  <div className="grid gap-2">
                    {questions[currentIndex].choices.map((c, idx) => {
                      const isCorrect = idx === questions[currentIndex].answerIndex;
                      const isSelected = selected === idx;
                      let bg = "bg-slate-100";
                      if (showExplanation) {
                        if (isCorrect) bg = "bg-green-100 border border-green-300";
                        else if (isSelected) bg = "bg-red-100 border border-red-300";
                      }
                      return (
                        <button
                          key={idx}
                          className={`text-left p-3 rounded-lg ${bg}`}
                          onClick={() => answerQuestion(idx)}
                        >
                          {c}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {showExplanation && (
                  <div className="p-3 bg-slate-50 rounded-lg">
                    <div className="font-semibold">Explanation</div>
                    <div className="text-sm text-slate-700">{questions[currentIndex].explanation}</div>
                    <div className="mt-2 flex gap-2">
                      <button className="px-3 py-1 rounded bg-indigo-600 text-white" onClick={nextQuestion}>Next</button>
                      <button className="px-3 py-1 rounded bg-slate-200" onClick={shuffleQuestions}>Shuffle Questions</button>
                    </div>
                  </div>
                )}

                {!showExplanation && (
                  <div className="flex gap-2">
                    <button className="px-3 py-1 rounded bg-indigo-600 text-white" onClick={() => setShowExplanation(true)}>Reveal Answer</button>
                    <button className="px-3 py-1 rounded bg-slate-200" onClick={shuffleQuestions}>Shuffle</button>
                  </div>
                )}

              </div>

            </section>

            <aside className="p-4 bg-white rounded-2xl shadow">
              <h2 className="text-xl font-bold mb-2">Quick Tips</h2>
              <ul className="list-disc pl-5 text-slate-700 space-y-2">
                <li>Read the question carefully — watch for keywords like <code>ALL</code>, <code>DISTINCT</code>, and aggregate functions.</li>
                <li>Visualize the table structure before writing a query.</li>
                <li>Practice using <code>JOIN</code>s with small example tables to understand relationships.</li>
              </ul>

              <div className="mt-6">
                <h3 className="font-semibold">Progress</h3>
                <p className="text-sm text-slate-600">You can reset progress, or add your own questions in the code.</p>
                <div className="mt-3 flex gap-2">
                  <button className="px-3 py-2 rounded bg-red-50 text-red-700" onClick={resetProgress}>Reset Progress</button>
                </div>
              </div>
            </aside>
          </main>
        )}

        {mode === "sandbox" && (
          <main className="grid md:grid-cols-2 gap-6">
            <section className="p-4 bg-white rounded-2xl shadow">
              <h2 className="text-xl font-bold mb-2">Interactive SQL Sandbox</h2>
              <p className="text-sm text-slate-500 mb-4">Run SQL queries against a tiny sample database (SQLite powered by sql.js).</p>

              <textarea
                className="w-full min-h-[160px] p-3 border rounded-lg font-mono text-sm"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <div className="flex gap-2 mt-2">
                <button className="px-3 py-2 rounded bg-indigo-600 text-white" onClick={runQuery}>Run</button>
                <button className="px-3 py-2 rounded bg-slate-100" onClick={() => setQuery("SELECT * FROM employees;")}>Reset Query</button>
              </div>

              <div className="mt-4">
                {queryError && <div className="p-3 bg-red-50 text-red-700 rounded">Error: {queryError}</div>}
                {queryResult && queryResult.length === 0 && <div className="p-3 bg-slate-50 rounded">No results.</div>}
                {queryResult && queryResult.map((r, idx) => (
                  <div key={idx} className="mt-3">
                    <div className="font-semibold">Result {idx + 1}</div>
                    <div className="overflow-auto mt-2 border rounded">
                      <table className="min-w-full text-sm">
                        <thead className="bg-slate-50">
                          <tr>
                            {r.columns.map((c) => <th key={c} className="px-3 py-2 text-left">{c}</th>)}
                          </tr>
                        </thead>
                        <tbody>
                          {r.rows.map((row, i) => (
                            <tr key={i} className={i % 2 === 0 ? "bg-white" : "bg-slate-50"}>
                              {r.columns.map((c) => <td key={c} className="px-3 py-2">{String(row[c])}</td>)}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}

                {!SQL && (
                  <div className="mt-3 text-sm text-slate-500">Loading SQLite engine... (requires sql.js)</div>
                )}
              </div>
            </section>

            <aside className="p-4 bg-white rounded-2xl shadow">
              <h2 className="text-xl font-bold mb-2">Sandbox Cheatsheet</h2>
              <ul className="list-disc pl-5 text-slate-700 space-y-2">
                <li><code>SELECT * FROM employees WHERE dept = 'Engineering';</code></li>
                <li><code>SELECT dept, COUNT(*) FROM employees GROUP BY dept;</code></li>
                <li><code>SELECT e.name, p.name AS project FROM employees e JOIN projects p ON e.id = p.lead_id;</code></li>
              </ul>

              <div className="mt-6">
                <h3 className="font-semibold">Notes</h3>
                <p className="text-sm text-slate-600">If you want to reset the sample DB, reload the page or re-run the schema via code (not exposed in UI).</p>
              </div>
            </aside>
          </main>
        )}

        {mode === "speedrun" && (
          <main className="p-4 bg-white rounded-2xl shadow">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold">Speed Run</h2>
              <div className="text-sm">Time Left: <span className="font-mono">{timeLeft}s</span></div>
            </div>

            {!isRunning && (
              <div className="mt-4">
                <p className="text-sm text-slate-600">Answer as many questions correctly as you can within the time limit. Correct answers +1 point, no penalty for wrong answers.</p>
                <div className="mt-3 flex gap-2">
                  <button className="px-3 py-2 rounded bg-indigo-600 text-white" onClick={startSpeedrun}>Start 60s Run</button>
                  <button className="px-3 py-2 rounded bg-slate-100" onClick={shuffleQuestions}>Shuffle Questions</button>
                </div>
              </div>
            )}

            {isRunning && (
              <div className="mt-4 grid md:grid-cols-2 gap-4">
                <div className="p-4 border rounded-lg">
                  <div className="font-semibold">Q: {questions[currentIndex].q}</div>
                  <div className="mt-3 grid gap-2">
                    {questions[currentIndex].choices.map((c, idx) => (
                      <button key={idx} className="p-2 rounded bg-slate-100 text-left" onClick={() => submitSpeedrunAnswer(idx)}>{c}</button>
                    ))}
                  </div>
                </div>

                <div className="p-4 border rounded-lg">
                  <div className="font-semibold">Score</div>
                  <div className="text-3xl font-bold mt-2">{speedScore}</div>
                  <div className="mt-4 text-sm text-slate-600">When the timer hits 0 your score will be saved to the leaderboard.</div>
                </div>
              </div>
            )}

          </main>
        )}

        {mode === "leaderboard" && (
          <main className="p-4 bg-white rounded-2xl shadow">
            <h2 className="text-xl font-bold mb-3">Leaderboard</h2>
            {leaderboard.length === 0 && <div className="text-sm text-slate-600">No runs recorded yet. Play a Speed Run to get on the board!</div>}
            <ol className="mt-3 space-y-2">
              {leaderboard.map((l, idx) => (
                <li key={l.id} className="p-3 border rounded-lg flex justify-between items-center">
                  <div>
                    <div className="font-semibold">Run #{leaderboard.length - idx}</div>
                    <div className="text-sm text-slate-600">{new Date(l.date).toLocaleString()}</div>
                  </div>
                  <div className="font-bold text-2xl">{l.points}</div>
                </li>
              ))}
            </ol>
            <div className="mt-4 flex gap-2">
              <button className="px-3 py-2 rounded bg-red-50 text-red-700" onClick={() => { setLeaderboard([]); localStorage.removeItem('sql_play_leaderboard'); }}>Clear</button>
              <button className="px-3 py-2 rounded bg-slate-100" onClick={() => setMode('learn')}>Back</button>
            </div>
          </main>
        )}

        <footer className="mt-8 text-sm text-slate-500">Built for practicing SQL — extend the questions, add real datasets, or connect to a backend for multi-user leaderboards.</footer>
      </div>
    </div>
  );
}
