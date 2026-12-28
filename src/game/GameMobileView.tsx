import React, { Component } from 'react';
import { Button } from 'antd';
import { RightOutlined, LeftOutlined } from '@ant-design/icons';
import MobileTable from '../common/table/MobileTable';
import GamePad from './GamePad/GamePad';
import { hasTouch, addListener } from '../utils/Utils';
import { GameViewType, IGameColumn, IRoundData, LeagueScoreTypeMap, IClaimApproved } from '../models/IGameModel';

interface GameMobileViewProps {
	gameID: string;
	gameMode?: string;
	leagueTitle?: string;
	currentView: GameViewType;
	rounds?: IRoundData[];
	ownCardsState?: (string | null)[];
	handleCardThrown: (card: string, player: number, currentRound: number, currentHand: number) => void;
	playersColumns: IGameColumn[];
	devicePlayerIndex: number | null;
	currentRound?: number;
	handleSave: (row: IRoundData, player?: number) => void;
	isDealer?: boolean;
	onCurrentViewChange: (view: GameViewType) => void;
	goToRound: (round: number) => void;
	leagueScores: LeagueScoreTypeMap;
	disableNextRound?: boolean;
	claimApproved?: IClaimApproved;
	claimActivated?: boolean;
	revealedCards?: { [playerIndex: number]: string[] };
	onClaimActivated?: () => void;
	onDropCards?: () => void;
	fluidHighestBidderEnabled?: boolean;
}

export default class GameMobileView extends Component<GameMobileViewProps> {
	private carouselEl: HTMLDivElement | null = null;
	private unListenSwipedLeft?: () => void;
	private unListenSwipedRight?: () => void;

	constructor(props: GameMobileViewProps) {
		super(props);

		this.carouselSwipedRight = this.carouselSwipedRight.bind(this);
		this.carouselSwipedLeft = this.carouselSwipedLeft.bind(this);
	}

	componentDidMount() {
		if (hasTouch() && this.carouselEl) {
			this.unListenSwipedLeft = addListener(
				this.carouselEl,
				'swiped-left',
				this.carouselSwipedLeft
			);
			this.unListenSwipedRight = addListener(
				this.carouselEl,
				'swiped-right',
				this.carouselSwipedRight
			);
		}
	}

	componentWillUnmount() {
		this.unListenSwipedLeft?.();
		this.unListenSwipedRight?.();
	}

	carouselSwipedLeft = () => {
		const { currentView, onCurrentViewChange } = this.props;

		if (currentView !== 'panel') {
			onCurrentViewChange('panel');
		} else if (this.carouselEl) {
			this.carouselEl.classList.add('bounce-left');
			setTimeout(() => this.carouselEl?.classList.remove('bounce-left'), 400);
		}
	};

	carouselSwipedRight() {
		const { currentView, onCurrentViewChange } = this.props;

		if (currentView !== 'table') {
			onCurrentViewChange('table');
		} else if (this.carouselEl) {
			this.carouselEl.classList.add('bounce-right');
			setTimeout(() => this.carouselEl?.classList.remove('bounce-right'), 400);
		}
	}

	nextRound = () => {
		const { goToRound, currentRound, rounds } = this.props;
		const round = Number(currentRound);
		const totalRounds = rounds?.length ?? 13;

		if (round < totalRounds) {
			goToRound?.(round + 1);
		}
	};

	toRoundBefore = () => {
		const { goToRound, currentRound } = this.props;
		const round = Number(currentRound);

		if (round !== 1) {
			goToRound?.(round - 1);
		}
	};

	render() {
		const {
			gameID,
			gameMode,
			ownCardsState,
			currentView,
			rounds,
			playersColumns,
			currentRound,
			handleSave,
			leagueScores,
			devicePlayerIndex,
			handleCardThrown,
			disableNextRound,
			isDealer,
			claimApproved,
			claimActivated,
			revealedCards,
			onClaimActivated,
			onDropCards,
			fluidHighestBidderEnabled,
		} = this.props;

		return (
			<div
				className={`game-mobile-view view-${currentView} ${
					gameMode === 'remote' ? 'mode-remote' : ''
				}`}
			>
				<div className="my-carousel" ref={(el) => (this.carouselEl = el)}>
					<div className={`my-carousel-slides-container ${currentView}`}>
						<div className="my-carousel-slide">
							<MobileTable
								dataSource={rounds}
								leagueScores={leagueScores}
								players={playersColumns}
								currentRound={currentRound}
								gameID={gameID}
								leagueTitle={this.props.leagueTitle}
							/>
						</div>
						<div className="my-carousel-slide">
							<GamePad
								gameMode={gameMode}
								ownCardsState={ownCardsState}
								onCardThrown={handleCardThrown}
								currentRound={currentRound}
								allRounds={rounds}
								players={playersColumns}
								devicePlayerIndex={devicePlayerIndex}
								onChange={handleSave}
								isDealer={isDealer}
								claimApproved={claimApproved}
								claimActivated={claimActivated}
								revealedCards={revealedCards}
								onClaimActivated={onClaimActivated}
								onDropCards={onDropCards}
								fluidHighestBidderEnabled={fluidHighestBidderEnabled}
							/>
						</div>
					</div>
				</div>
				{this.showNavigation() && (
					<div className="round-navigation">
						{currentRound !== 1 && (
							<Button
								type="primary"
								className="left"
								ghost
								onClick={this.toRoundBefore}
							>
								<LeftOutlined />
								{`Round ${(currentRound as number) - 1}`}
							</Button>
						)}

						{currentRound !== (rounds?.length ?? 13) && (
							<Button type="primary" ghost onClick={this.nextRound} disabled={disableNextRound}>
								{`Round ${Number(currentRound) + 1}`}
								<RightOutlined />
							</Button>
						)}
					</div>
				)}
			</div>
		);
	}

	showNavigation() {
		const { gameMode, ownCardsState, currentView } = this.props;

		return (
			gameMode !== 'remote' ||
			(ownCardsState || []).length === 0 ||
			currentView === 'table'
		);
	}
}
