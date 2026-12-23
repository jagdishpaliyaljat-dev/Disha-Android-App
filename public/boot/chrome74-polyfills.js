/* Android 10 (Chromium 74) WebView ES2020-ES2023 runtime polyfills */
(function() {
  if (typeof Object.hasOwn !== 'function') {
    Object.hasOwn = function(target, propertyKey) {
      if (target === null || target === undefined) {
        throw new TypeError('Cannot convert undefined or null to object');
      }
      return Object.prototype.hasOwnProperty.call(Object(target), propertyKey);
    };
  }
  if (typeof Promise !== 'undefined' && typeof Promise.allSettled !== 'function') {
    Promise.allSettled = function(iterable) {
      var arr = Array.from(iterable || []);
      return Promise.all(arr.map(function(item) {
        return Promise.resolve(item).then(
          function(value) { return { status: 'fulfilled', value: value }; },
          function(reason) { return { status: 'rejected', reason: reason }; }
        );
      }));
    };
  }
  if (typeof Array.prototype.at !== 'function') {
    Object.defineProperty(Array.prototype, 'at', {
      value: function(n) {
        var len = this.length >>> 0;
        var k = Math.trunc(n) || 0;
        if (k < 0) k += len;
        if (k < 0 || k >= len) return undefined;
        return this[k];
      },
      writable: true,
      configurable: true
    });
  }
  if (typeof String.prototype.at !== 'function') {
    Object.defineProperty(String.prototype, 'at', {
      value: function(n) {
        var s = String(this);
        var len = s.length;
        var k = Math.trunc(n) || 0;
        if (k < 0) k += len;
        if (k < 0 || k >= len) return undefined;
        return s.charAt(k);
      },
      writable: true,
      configurable: true
    });
  }
  if (typeof String.prototype.replaceAll !== 'function') {
    Object.defineProperty(String.prototype, 'replaceAll', {
      value: function(searchValue, replaceValue) {
        var s = String(this);
        if (searchValue instanceof RegExp) {
          if (!searchValue.global) {
            throw new TypeError('String.prototype.replaceAll called with a non-global RegExp argument');
          }
          return s.replace(searchValue, replaceValue);
        }
        var needle = String(searchValue);
        if (needle === '') {
          return s.split('').join(String(replaceValue)).replace(/^/, String(replaceValue)).replace(/$/, String(replaceValue));
        }
        return s.split(needle).join(String(replaceValue));
      },
      writable: true,
      configurable: true
    });
  }
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID !== 'function' && typeof crypto.getRandomValues === 'function') {
    crypto.randomUUID = function() {
      var bytes = new Uint8Array(16);
      crypto.getRandomValues(bytes);
      bytes[6] = (bytes[6] & 0x0f) | 0x40;
      bytes[8] = (bytes[8] & 0x3f) | 0x80;
      var hex = [];
      for (var i = 0; i < 16; i++) {
        hex.push((bytes[i] + 0x100).toString(16).slice(1));
      }
      return (
        hex[0] + hex[1] + hex[2] + hex[3] + '-' +
        hex[4] + hex[5] + '-' +
        hex[6] + hex[7] + '-' +
        hex[8] + hex[9] + '-' +
        hex[10] + hex[11] + hex[12] + hex[13] + hex[14] + hex[15]
      );
    };
  }
})();
