'use strict';
// A stand-in for the database client: keeps what it is sent and answers from a list of [pattern, rows].

function fakeClient(answers = []) {
  const sent = [];
  return {
    sent,
    async query(text, params = []) {
      sent.push({ text, params });
      const hit = answers.find(([pattern]) => pattern.test(text));
      return { rows: hit ? hit[1] : [] };
    },
  };
}

module.exports = { fakeClient };
