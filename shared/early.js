(() => {
  //@@use HOME
  //@@use PER
  //@@use label
  //@@use query
  //@@use archiveMatch
  //@@use pageOf
  //@@use cur
  //@@use feedURL
  const { dataset } = document.documentElement;
  dataset.listWait = '';
  setTimeout(() => delete dataset.listWait, 5000);
  if (archiveMatch) return;
  const url = feedURL(cur);
  window.pickkerEarlyFeed = { url, response: fetch(url).catch(() => null) };
})();
