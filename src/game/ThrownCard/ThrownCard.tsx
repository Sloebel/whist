import React, { useState, useLayoutEffect, useRef } from 'react';
import './ThrownCard.scss';

const cardImages = import.meta.glob<string>('../../images/playCards/*.svg', { eager: true, import: 'default' });

export type ThrownCardType = 'top' | 'left' | 'right' | 'bottom';

export interface IThrownCardProps {
	card?: string;
	thrownType: ThrownCardType;
	from?: { top: number; left: number };
	to: { top: number; left: number };
	hasWinner?: boolean;
}

const ThrownCard = (props: IThrownCardProps) => {
	const { card, thrownType, from, to, hasWinner } = props;
	const [style, setStyle] = useState(from ?? to);
	const ref = useRef<HTMLDivElement>(null);

	useLayoutEffect(() => {
		if (ref.current) {
			void ref.current.offsetHeight;
		}
		setStyle({ top: to.top, left: to.left });
	}, [to.top, to.left]);

	return (
		<div ref={ref} className={`thrown-card ${thrownType} ${hasWinner ? 'has-winner' : ''}`} style={{ ...style }}>
			{card && <img src={cardImages[`../../images/playCards/${card}.svg`]} alt="" style={{ width: '90px' }} />}
		</div>
	);
};

export default ThrownCard;
