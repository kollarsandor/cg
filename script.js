(function () {
  var BUFFER_PX = 1200;
  var ESTIMATED_HEIGHT = 300;

  var processed = [];
  var placeholders = [];
  var measuredHeights = {};
  var observer;

  function getConversationMessages(conversation) {
    var messages = [];
    var currentNode = conversation.current_node;
    while (currentNode != null) {
      var node = conversation.mapping[currentNode];
      if (
        node.message &&
        node.message.id &&
        node.message.content &&
        node.message.content.parts &&
        node.message.content.parts.length > 0 &&
        (node.message.author.role !== "system" ||
          (node.message.metadata && node.message.metadata.is_user_system_prompt))
      ) {
        var author = node.message.author.role;
        if (author === "assistant" || author === "tool") {
          author = "ChatGPT";
        } else if (
          author === "system" &&
          node.message.metadata &&
          node.message.metadata.is_user_system_message
        ) {
          author = "Custom user info";
        }
        if (
          node.message.content.content_type === "text" ||
          node.message.content.content_type === "multimodal_text"
        ) {
          var parts = [];
          for (var i = 0; i < node.message.content.parts.length; i++) {
            var part = node.message.content.parts[i];
            if (typeof part === "string" && part.length > 0) {
              parts.push({ text: part });
            } else if (part && part.content_type === "audio_transcription") {
              parts.push({ transcript: part.text });
            }
          }
          if (parts.length > 0) {
            messages.push({ id: node.message.id, author: author, parts: parts });
          }
        }
      }
      currentNode = node.parent;
    }
    return messages.reverse();
  }

  function buildConversationElement(conv, messages) {
    var div = document.createElement("div");
    div.className = "conversation";

    var title = document.createElement("h4");
    title.textContent = conv.title || "";
    div.appendChild(title);

    for (var j = 0; j < messages.length; j++) {
      var msg = messages[j];
      var pre = document.createElement("pre");
      pre.className = "message";

      var authorDiv = document.createElement("div");
      authorDiv.className = "author";
      authorDiv.textContent = msg.author;
      pre.appendChild(authorDiv);

      if (msg.parts) {
        for (var k = 0; k < msg.parts.length; k++) {
          var part = msg.parts[k];
          if (part.text) {
            var textDiv = document.createElement("div");
            textDiv.textContent = part.text;
            pre.appendChild(textDiv);
          } else if (part.transcript) {
            var tDiv = document.createElement("div");
            tDiv.textContent = "[Transcript]: " + part.transcript;
            pre.appendChild(tDiv);
          }
        }
        if (
          typeof assetsJson !== "undefined" &&
          assetsJson &&
          Object.prototype.hasOwnProperty.call(assetsJson, msg.id)
        ) {
          var fileNames = assetsJson[msg.id];
          for (var l = 0; l < fileNames.length; l++) {
            var fileDiv = document.createElement("div");
            fileDiv.append("[File]: ");
            var fileLink = document.createElement("a");
            fileLink.href = fileNames[l];
            fileLink.textContent = fileNames[l];
            fileDiv.appendChild(fileLink);
            pre.appendChild(fileDiv);
          }
        }
      }

      div.appendChild(pre);
    }

    return div;
  }

  function renderPlaceholder(idx) {
    var ph = placeholders[idx];
    if (ph.rendered) return;
    ph.rendered = true;

    var height = measuredHeights[idx] !== undefined ? measuredHeights[idx] : null;
    if (height !== null) {
      ph.el.style.minHeight = "";
    }

    ph.el.style.background = "";
    ph.el.style.border = "";
    ph.el.style.margin = "";
    ph.el.style.padding = "";

    var conv = processed[idx];
    var built = buildConversationElement(conv.data, conv.messages);
    ph.el.appendChild(built);
  }

  function unrenderPlaceholder(idx) {
    var ph = placeholders[idx];
    if (!ph.rendered) return;
    ph.rendered = false;

    var rect = ph.el.getBoundingClientRect();
    var scrollTop = window.pageYOffset || document.documentElement.scrollTop;
    var absTop = rect.top + scrollTop;
    measuredHeights[idx] = ph.el.offsetHeight;

    while (ph.el.firstChild) {
      ph.el.removeChild(ph.el.firstChild);
    }

    ph.el.style.minHeight = measuredHeights[idx] + "px";
    ph.el.style.background = "#f3f3f3";
    ph.el.style.border = "1px solid black";
    ph.el.style.margin = "0";
    ph.el.style.padding = "20px";
  }

  function onIntersect(entries) {
    for (var e = 0; e < entries.length; e++) {
      var entry = entries[e];
      var idx = parseInt(entry.target.dataset.idx, 10);
      if (entry.isIntersecting) {
        renderPlaceholder(idx);
        renderNeighbors(idx);
      } else {
        var rect = entry.target.getBoundingClientRect();
        var distanceAbove = -rect.bottom;
        var distanceBelow = rect.top - window.innerHeight;
        if (distanceAbove > BUFFER_PX || distanceBelow > BUFFER_PX) {
          unrenderPlaceholder(idx);
        }
      }
    }
  }

  function renderNeighbors(idx) {
    var viewportH = window.innerHeight;
    var accum = 0;
    var i = idx + 1;
    while (i < processed.length && accum < BUFFER_PX) {
      renderPlaceholder(i);
      accum += measuredHeights[i] !== undefined ? measuredHeights[i] : ESTIMATED_HEIGHT;
      i++;
    }
    accum = 0;
    i = idx - 1;
    while (i >= 0 && accum < BUFFER_PX) {
      renderPlaceholder(i);
      accum += measuredHeights[i] !== undefined ? measuredHeights[i] : ESTIMATED_HEIGHT;
      i--;
    }
  }

  function init() {
    for (var i = 0; i < jsonData.length; i++) {
      var conv = jsonData[i];
      var messages = getConversationMessages(conv);
      processed.push({ data: conv, messages: messages });
    }

    var root = document.getElementById("root");

    observer = new IntersectionObserver(onIntersect, {
      rootMargin: BUFFER_PX + "px 0px " + BUFFER_PX + "px 0px",
      threshold: 0,
    });

    var fragment = document.createDocumentFragment();
    for (var j = 0; j < processed.length; j++) {
      var el = document.createElement("div");
      el.dataset.idx = j;
      el.style.minHeight = ESTIMATED_HEIGHT + "px";
      el.style.background = "#f3f3f3";
      el.style.border = "1px solid black";
      el.style.padding = "20px";
      el.style.boxSizing = "border-box";

      placeholders.push({ el: el, rendered: false });
      fragment.appendChild(el);
      observer.observe(el);
    }
    root.appendChild(fragment);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
