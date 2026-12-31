import React from 'react';
import ResultCard, { type ResultProps } from '../../img/views/ResultCard';
import { renderPage } from '../../services/renderer';

export const renderResult = (props: ResultProps) => renderPage(React.createElement(ResultCard, props), 92);
