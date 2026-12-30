import React, { Component } from 'react';
import { RouteComponentProps } from 'react-router-dom';
import { fire, auth } from '../firebase';
import withAuthorization from '../authentication/withAuthorization';
import { UserContext } from '../authentication/AuthUserContext';
import { ILeagueModel } from '../models/ILeagueModel';
import MainMenu from './MainMenu';
import ContinueGame from './ContinueGame';
import LeagueService, { IGameInProgress } from '../services/LeagueSrv';
import * as routes from './../constants/routes';
import { Dialogs } from './../constants/dialogs';

interface IMainState {
	activeLeagues: ILeagueModel[];
	newLeague: boolean;
	resumeLeague: boolean;
	theme: boolean;
	loading: boolean;
	// undefined while looking for it, null when there is none
	gameInProgress?: IGameInProgress | null;
}

interface IMainProps extends RouteComponentProps {}

class Main extends Component<IMainProps, IMainState> {
	private latestSearch = 0;
	private activeLeaguesRef = fire.database().ref('leagues/list').orderByChild('active').equalTo(true);

	state: IMainState = {
		activeLeagues: [],
		newLeague: false,
		resumeLeague: false,
		theme: false,
		loading: false
	};

	componentDidMount() {
		this.fetch();
	}

	componentWillUnmount() {
		this.latestSearch++;
		this.activeLeaguesRef.off('value');
	}

	private fetch() {
		this.activeLeaguesRef.on('value', snapshot => {
			if (snapshot.val()) {
				const userId = fire.auth().currentUser?.uid;

				// TODO: Denormalize by maintaining a `userLeagues/{userId}` index in Firebase
				// so we can query the user's leagues directly instead of fetching all active
				// leagues and filtering client-side.

				const activeLeagues = Object.values(snapshot.val() as Record<string, ILeagueModel>).filter(({ players }) =>
					Object.values(players).some(({ key }) => key === userId)
				);

				this.setState({ activeLeagues, loading: false });
				this.findGameInProgress(activeLeagues);
			} else {
				this.setState({ gameInProgress: null });
			}
		});
	}

	private async findGameInProgress(activeLeagues: ILeagueModel[]) {
		const search = ++this.latestSearch;
		let gameInProgress: IGameInProgress | null = null;

		try {
			gameInProgress = await LeagueService.findGameInProgress(activeLeagues);
		} catch (error) {
			console.error('Could not look for a game in progress', error);
		}

		// skip the answer if the leagues changed or the player left while waiting for it
		if (search === this.latestSearch) {
			this.setState({ gameInProgress });
		}
	}

	private continueGame = () => {
		const { gameInProgress } = this.state;

		if (gameInProgress) {
			const { leagueID, gameID } = gameInProgress;
			this.props.history.push(`${routes.LEAGUE}/${leagueID}${routes.GAME}/${gameID}`);
		}
	};

	private showResumeLeagueDialog = () => {
		this.setState({ resumeLeague: true });
	};

	private closeResumeLeagueDialog = (leagueID?: number) => {
		this.setState({ resumeLeague: false });
		this.navigateToLeague(leagueID);
	};

	private showNewLeagueDialog = () => {
		this.setState({ newLeague: true });
	};

	private closeNewLeagueDialog = (leagueID?: number) => {
		this.setState({ newLeague: false });
		this.navigateToLeague(leagueID);
	};

	private showThemeDialog = () => {
		this.setState({ theme: true });
	};

	private closeThemeDialog = () => {
		this.setState({ theme: false });
	};

	private navigateToLeague(leagueID?: number) {
		if (leagueID) {
			this.props.history.push(`${routes.LEAGUE}/${leagueID}`);
		}
	}

	render() {
		return (
			<div className="app-main">
				<ContinueGame
					game={this.state.gameInProgress}
					hasLeagues={this.state.activeLeagues.length > 0}
					onContinue={this.continueGame}
				/>
				<MainMenu
					items={[
						{
							text: 'Resume League',
							onClick: this.showResumeLeagueDialog,
							dialog: Dialogs.RESUME_LEAGUE,
							disabled: this.state.activeLeagues.length === 0,
							dialogProps: {
								afterClose: this.closeResumeLeagueDialog,
								visible: this.state.resumeLeague,
								activeLeagues: this.state.activeLeagues
							}
						},
						{
							text: 'Create League',
							onClick: this.showNewLeagueDialog,
							dialog: Dialogs.NEW_LEAGUE,
							dialogProps: {
								onAfterClose: this.closeNewLeagueDialog,
								visible: this.state.newLeague
							}
						},
						{ text: 'Leagues Score Board', onClick: () => this.props.history.push(routes.SCORE_BOARD) },
						{
							text: 'Theme',
							onClick: this.showThemeDialog,
							dialog: Dialogs.THEME,
							dialogProps: {
								onAfterClose: this.closeThemeDialog,
								visible: this.state.theme
							}
						},
						{
							text: 'Sign Out',
							onClick: auth.signOut
						}
					]}
				/>
			</div>
		);
	}
}

const authCondition = (authUser: UserContext) => !!authUser;

export default withAuthorization<IMainProps>(authCondition)(Main);
