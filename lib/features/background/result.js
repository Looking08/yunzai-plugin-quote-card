import ResultCard from "../../img/views/ResultCard.js";
import { renderPage } from "../../services/renderer/index.js";
import React from "react";

// src/features/background/result.ts
const renderResult = (props) => renderPage(React.createElement(ResultCard, props), 92);

export { renderResult };