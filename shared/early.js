(() => {
  //@@use HOME
  //@@use PER
  //@@use feedFetch
  //@@use BATCH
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
  const url = feedURL(query ? 1 : (cur - 1) * PER + 1);
  window.pickkerEarlyFeed = { url, response: feedFetch(url).catch(() => null) };
})();
