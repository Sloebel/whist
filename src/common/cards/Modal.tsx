import React, { useState, useEffect, useCallback } from 'react';
import { Button, Modal } from 'antd';
import Icon, { DownOutlined, QuestionOutlined } from '@ant-design/icons';
import { Spade, Hart, Diamond, Club } from './Icons';
import { CARDS } from '../../constants/cards';
import './Modal.scss';

type TrumpKey = CARDS | string;

interface CardsModalProps {
	trump?: TrumpKey;
	onChange: (value: string) => void;
	disabled?: boolean;
	visible?: boolean;
	/** The wide button in the middle of the table, with words that say what a tap does */
	labelled?: boolean;
	/** The player must choose a trump now */
	needed?: boolean;
}

const trumpIconMap: Record<string, React.FC> = {
	SPADE: Spade,
	HART: Hart,
	DIAMOND: Diamond,
	CLUB: Club
};

const CardsModal: React.FC<CardsModalProps> = ({
	trump,
	onChange,
	disabled,
	visible: visibleProp,
	labelled,
	needed
}) => {
	const [visible, setVisible] = useState(false);

	useEffect(() => {
		if (visibleProp !== undefined) {
			setVisible(visibleProp);
		}
	}, [visibleProp]);

	const onTrumpSelect = useCallback(
		(value: string) => {
			onChange(value);
			setVisible(false);
		},
		[onChange]
	);

	const symbol = trump ? trump === 'NT' ? 'NT' : <Icon component={trumpIconMap[trump]} /> : <QuestionOutlined />;

	return (
		<div className="cards-modal">
			{labelled ? (
				<Button
					className={`trump-btn ${needed && !trump ? 'btn-action' : ''}`}
					onClick={() => setVisible(true)}
					disabled={disabled}
				>
					{(trump || disabled) && <span className="trump-symbol">{symbol}</span>}
					{!disabled && (
						<span className={trump ? 'trump-change' : ''}>
							{trump ? 'Change' : 'Choose trump'} <DownOutlined />
						</span>
					)}
				</Button>
			) : (
				<>
					trump
					<Button className="card-btn" onClick={() => setVisible(true)} disabled={disabled}>
						{symbol}
					</Button>
				</>
			)}
			<Modal
				title="Choose trump"
				footer={null}
				open={visible}
				onCancel={() => setVisible(false)}
				className="cards-modal-dialog"
			>
				{Object.values(CARDS).map(card => (
					<Button key={card} className="card-btn" onClick={() => onTrumpSelect(card)}>
						{trumpIconMap[card] ? <Icon component={trumpIconMap[card]} /> : card}
					</Button>
				))}
			</Modal>
		</div>
	);
};

export default CardsModal;
