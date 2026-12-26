(function (root) {
  function stackTail() {}

  if (typeof module === 'object' && module.exports)
    module.exports = { stackTail };
  else
    root.wormateStackTail = stackTail;
})(typeof window === 'undefined' ? globalThis : window);