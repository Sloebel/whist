import React from 'react';
import { isMockData } from '../../firebase/fire';
import './DataModeBadge.scss';

// Shown only in local development, so it is always clear which data you are changing
const DataModeBadge: React.FC = () => {
	if (import.meta.env.MODE !== 'development') return null;

	return (
		<div className={`data-mode-badge ${isMockData ? 'mock' : 'real'}`}>{isMockData ? 'Mock data' : 'REAL DATA'}</div>
	);
};

export default DataModeBadge;
