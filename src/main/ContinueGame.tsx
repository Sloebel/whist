import React from 'react';
import { Button } from 'antd';
import { RightOutlined } from '@ant-design/icons';
import { IGameInProgress } from '../services/LeagueSrv';
import './Main.scss';

interface ContinueGameProps {
	// newest first, undefined while looking for them
	games?: IGameInProgress[];
	hasLeagues: boolean;
	onContinue: (game: IGameInProgress) => void;
}

const ContinueGame: React.FC<ContinueGameProps> = ({ games, hasLeagues, onContinue }) => {
	const [game, ...otherGames] = games || [];

	if (game) {
		return (
			<div className="continue-game">
				<h2>{game.leagueTitle}</h2>
				<p>
					Game {game.gameID}, round {game.round}
				</p>
				<Button className="btn-action" size="large" block onClick={() => onContinue(game)}>
					Continue game
				</Button>
				{otherGames.length > 0 && (
					<div className="other-games">
						<h3>Also in progress</h3>
						{otherGames.map(other => (
							<button key={other.leagueID} type="button" className="other-game" onClick={() => onContinue(other)}>
								<span className="other-game-league">{other.leagueTitle}</span>
								<span className="other-game-round">
									Game {other.gameID}, round {other.round}
								</span>
								<RightOutlined aria-hidden />
							</button>
						))}
					</div>
				)}
			</div>
		);
	}

	return (
		<div className="continue-game">
			{games ? (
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
