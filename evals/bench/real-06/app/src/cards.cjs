'use strict';
// The cards, in memory; `save` gets the whole list after every change.
function openCards(list, { save = () => {} } = {}) {
  let cards = new Map(list.map((card) => [card.number, { ...card }]));

  return {
    find(number) {
      const card = cards.get(number);
      return card ? { ...card } : null;
    },

    take(number, amount) {
      const card = cards.get(number);
      const next = new Map(cards).set(number, { ...card, balance: card.balance - amount });
      save([...next.values()]);
      cards = next;
      return this.find(number);
    },
  };
}

module.exports = { openCards };
