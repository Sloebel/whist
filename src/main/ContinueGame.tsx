import React from 'react';
import { Button } from 'antd';
import { IGameInProgress } from '../services/LeagueSrv';
import './Main.scss';

interface ContinueGameProps {
	// undefined while looking for it, null when there is none
	game?: IGameInProgress | null;
	hasLeagues: boolean;
	onContinue: () => void;
}

const ContinueGame: React.FC<ContinueGameProps> = ({ game, hasLeagues, onContinue }) => {
	if (game) {
		return (
			<div className="continue-game">
				<h2>{game.leagueTitle}</h2>
				<p>
					Game {game.gameID}, round {game.round}
				</p>
				<Button className="btn-action" size="large" block onClick={onContinue}>
					Continue game
				</Button>
			</div>
		);
	}

	return (
		<div className="continue-game">
			{game === null ? (
				<>
					<h2>No game in progress</h2>
					<p>{hasLeagues ? 'Resume a league to start a new game.' : 'Create a league to start playing.'}</p>
				</>
			) : (
				<p>Looking for your game...</p>
			)}
		</div>
	);
};

export default ContinueGame;
