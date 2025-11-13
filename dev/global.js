// pubSub pattern
const pubSub = {
  events: {},
  subscribe: (eventName, callback) => {
    if (!pubSub.events[eventName]) {
      pubSub.events[eventName] = [];
    }
    pubSub.events[eventName].push(callback);
  },
  publish: (eventName, data) => {
    if (!pubSub.events[eventName]) {
      return;
    }
    pubSub.events[eventName].forEach(callback => callback(data));
  },
};

pubSub.subscribe('global-styles', data => {
  console.log(data);
});

pubSub.publish('global-styles', 'Hello, world!');

console.log('global.js loaded');
