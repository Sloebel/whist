import React from 'react';
import type firebase from 'firebase/compat/app';
import { fire } from '../firebase';
import { Route, Link, RouteComponentProps } from 'react-router-dom';
import withAuthorization from '../authentication/withAuthorization';
import { Menu, Layout, message, Tag, Drawer } from 'antd';
import {
	DashboardOutlined,
	GoldOutlined,
	ExportOutlined,
	PlusOutlined,
	MenuOutlined,
	CloseOutlined
} from '@ant-design/icons';
import './League.scss';
import GameTab from '../game/GameTab';
import * as routes from '../constants/routes';
import gameDataTpl from '../dataTemplates/gameTpl';
import Loader from '../common/loader/Loader';
import LeagueSummary from '../leagueSummary/LeagueSummary';
import Dialog from '../dialogs/Dialog';
import { Dialogs } from '../constants/dialogs';
import { ILeagueModel } from '../models/ILeagueModel';
import { MenuInfo } from 'rc-menu/lib/interface';
import { GameMode, GAME_STATUS } from '../models/IGameModel';
import { UserContext } from '../authentication/AuthUserContext';
import LeagueService from '../services/LeagueSrv';
import { shufflePlayers } from '../utils/game-utils';
import { IPlayer } from '../models/IPlayerModel';

const { Content } = Layout;
const SubMenu = Menu.SubMenu;

export interface ILeagueState {
	loading: boolean;
	menuSelected: string | 'dashboard';
	league: Partial<ILeagueModel>;
	leagueGames: Array<any>;
	drawerVisible: boolean;
	newGameDialog: boolean;
	gamesLoaded: boolean;
}

// The leagues where this player is starting a game now. It isn't in the state because an online game
// still starts if the player leaves this page while waiting for the others to join.
const startingGames = new Set<string>();

type TParams = { leagueID?: string };

export interface ILeagueProps extends RouteComponentProps<TParams> {}

class League extends React.Component<ILeagueProps, ILeagueState> {
	private leagueRef: firebase.database.Reference;
	private leagueGamesRef: firebase.database.Reference;
	private isUnmounted = false;

	constructor(props: ILeagueProps) {
		super(props);

		const { location, match } = props;
		const { leagueID } = match.params;

		const matchGame = location.pathname.match(/game\/[1-9]/g);
		const gameID = matchGame && matchGame.length ? matchGame[0].split('/')[1] : false;

		this.state = {
			loading: false,
			menuSelected: gameID || 'dashboard',
			league: { title: '', players: [] },
			leagueGames: [],
			drawerVisible: false,
			newGameDialog: false,
			gamesLoaded: false
			// activeGame: `0`
		};

		/* Create reference to messages in Firebase Database */
		const dbRef = fire.database().ref();
		this.leagueRef = dbRef.child(`leagues/list/_${leagueID}`);
		this.leagueGamesRef = dbRef.child(`leagueGames/_${leagueID}`);

		this.handleMenuItemClick = this.handleMenuItemClick.bind(this);
		this.newGameDialogHandler = this.newGameDialogHandler.bind(this);
	}

	public componentDidMount() {
		this.fetch();
	}

	public componentWillUnmount() {
		this.isUnmounted = true;

		if (this.state.newGameDialog) {
			this.stopStarting();
		}

		this.leagueRef.off('value');
	}

	private fetch() {
		this.setState({ loading: true });
		this.leagueRef.on('value', snapshot => {
			const leagueData: ILeagueModel = snapshot.val();

			if (leagueData) {
				this.setState({
					league: {
						...this.state.league,
						...leagueData
					},
					loading: false
				});

				// Left from an earlier visit. Only this player can clear it.
				if (leagueData.blockedBy === fire.auth().currentUser?.uid && !this.isStarting()) {
					this.unblockLeague();
				}
			}
		});

		this.leagueGamesRef.on('child_added', snapshot => {
			this.setState(prevState => {
				return { leagueGames: [...prevState.leagueGames, snapshot.val()] };
			});
		});

		this.leagueGamesRef.on('child_changed', snapshot => {
			console.log('child_changed', snapshot.val());
			this.setState(prevState => {
				const leagueGames = prevState.leagueGames;
				const changedIndex = leagueGames.findIndex(game => game.gameID === snapshot.val().gameID);

				return {
					leagueGames: [
						...leagueGames.slice(0, changedIndex),
						{
							...snapshot.val()
						},
						...leagueGames.slice(changedIndex + 1)
					]
				};
			});
		});

		// Comes after a child_added for every game.
		this.leagueGamesRef.once('value', () => this.setState({ gamesLoaded: true }));
	}

	public render() {
		const { match } = this.props;
		const { league, loading, drawerVisible } = this.state;
		const { leagueID, players } = league;

		return (
			<Layout className="league-container">
				<Drawer
					getContainer={false}
					width={250}
					open={drawerVisible}
					placement="left"
					closable={false}
					bodyStyle={{ padding: 0 }}
					onClose={this.toggleDrawer}
				>
					<div className="drawer-title">
						{league.title}
						{league.isDemo && (
							<Tag color="orange" className="demo-tag">
								Demo
							</Tag>
						)}
					</div>
					{this.getMenu()}
				</Drawer>
				<button className={`drawer-handle ${drawerVisible ? 'drawer-open' : ''}`} onClick={this.toggleDrawer}>
					{drawerVisible ? <CloseOutlined /> : <MenuOutlined />}
				</button>
				{loading && <Loader className="with-mask" />}
				<Layout>
					<Content style={{ overflow: 'auto' }}>
						<Route
							path={`${routes.LEAGUE}/:leagueID/game/:gameID`}
							render={props =>
								!!leagueID ? (
									<GameTab
										{...props}
										players={players as IPlayer[]}
										leagueTitle={league.title}
										// loading={loading}
										loaderStateCb={this.setLoaderState}
									/>
								) : (
									<Loader />
								)
							}
						/>
						<Route
							exact
							path={match.url}
							render={props => (!!leagueID ? <LeagueSummary {...props} league={league} /> : <Loader />)}
						/>
					</Content>
				</Layout>
			</Layout>
		);
	}

	private getMenu() {
		const { match } = this.props;
		const { leagueGames, menuSelected, newGameDialog } = this.state;

		return (
			<Menu
				mode="inline"
				selectedKeys={[menuSelected]}
				defaultOpenKeys={['gamesSub']}
				onClick={this.handleMenuItemClick}
				className="league-menu"
			>
				<Menu.Item key="dashboard">
					<DashboardOutlined /> <Link to={`${match.url}`}>League Summary</Link>
				</Menu.Item>
				<SubMenu
					key="gamesSub"
					title={
						<span>
							<GoldOutlined />
							<span>Games</span>
						</span>
					}
				>
					{leagueGames.map((game, i) => (
						<Menu.Item key={game.gameID.toString()}>
							<Link to={`${match.url}${routes.GAME}/${game.gameID}`}>Game {game.gameID}</Link>
						</Menu.Item>
					))}

					<Menu.Item key="new_game" disabled={!this.canStartGame()}>
						<PlusOutlined />
						<span>New Game</span>
					</Menu.Item>
				</SubMenu>
				{newGameDialog && (
					<Dialog
						dialog={Dialogs.NEW_GAME}
						dialogProps={{
							visible: true,
							onAfterClose: this.newGameDialogHandler
						}}
					/>
				)}
				<Menu.Item key="main_menu">
					<ExportOutlined className={'rotate-180'} /> <Link to={`/`}>To Main Menu</Link>
				</Menu.Item>
			</Menu>
		);
	}

	private toggleDrawer = () => {
		this.setState({
			drawerVisible: !this.state.drawerVisible
		});
	};

	private setLoaderState = (loading: boolean) => {
		this.setState({ loading });
	};

	private handleMenuItemClick(item: MenuInfo): void {
		const key = item.key;

		if (key === 'new_game') {
			this.startNewGame();
		} else if (key !== 'main_menu' && key !== this.state.menuSelected) {
			this.setState({ menuSelected: key });
		}

		setTimeout(this.toggleDrawer, 200);
	}

	private async startNewGame() {
		startingGames.add(this.leagueKey);
		this.forceUpdate();

		try {
			// trying to block the leauge database by adding to the league blockedBy attribute value with the user Id
			// together with the database rules preventing other user from updating the league data
			await this.blockLeague();
		} catch (error) {
			console.error(error);
			startingGames.delete(this.leagueKey);
			this.forceUpdate();
			message.warning('One of the players is blocking!!');
			return;
		}

		// Another player may have started a game just before the league was blocked.
		if (!(await this.getLastGame()).isFinished) {
			this.stopStarting();
			message.warning('Last Game is not finished yet!!');
		} else if (this.isUnmounted) {
			this.stopStarting();
		} else {
			this.setNewGameDialogState(true);
		}
	}

	private async blockLeague() {
		const blockedByRef = this.leagueRef.child('blockedBy');

		await blockedByRef.set(fire.auth().currentUser?.uid);
		// If the player closes the app before the game starts, the others can start one.
		blockedByRef.onDisconnect().remove();
	}

	private unblockLeague() {
		const blockedByRef = this.leagueRef.child('blockedBy');

		blockedByRef.onDisconnect().cancel();
		blockedByRef.remove().catch(error => console.error(error));
	}

	private stopStarting() {
		startingGames.delete(this.leagueKey);
		this.unblockLeague();
		this.forceUpdate();
	}

	private get leagueKey() {
		return `${this.leagueRef.key}`;
	}

	private isStarting() {
		return startingGames.has(this.leagueKey);
	}

	private setNewGameDialogState = (show: boolean) => {
		this.setState({
			newGameDialog: show
		});
	};

	private newGameDialogHandler(gameMode: GameMode) {
		this.setState({
			newGameDialog: false
		});

		if (gameMode === 'local') {
			this.addGame(gameMode);
		} else if (gameMode === 'remote') {
			this.setState({ loading: true });
			// ask other players to join the game
			const { league, leagueGames } = this.state;
			const newGameId = leagueGames.length + 1;

			LeagueService.invitePlayers({ ...league }, newGameId).then(() => {
				console.log('inventation resolved- ok to add game');
				this.addGame('remote');
				this.setState({ loading: false });
			});
		}
	}

	private addGame = async (gameMode: GameMode) => {
		const { leagueID, players } = this.state.league;

		const { history, match } = this.props;
		const lastGame = await this.getLastGame();

		// The league isn't blocked if the connection was lost while the other players joined.
		if (!lastGame.isFinished) {
			this.stopStarting();
			message.warning('Last Game is not finished yet!!');
			return;
		}

		const newGameId = lastGame.gameID + 1;
		const newGameKey = fire.database().ref().child('games').push().key;

		const gameTpl = gameDataTpl(players as IPlayer[], gameMode);
		const updates: { [key: string]: any } = {};

		updates[`/games/${newGameKey}`] = {
			gameID: newGameId,
			dealer: gameMode === 'remote' ? fire.auth().currentUser?.uid : '',
			...gameTpl.gameData
		};
		updates[`/leagueGames/_${leagueID}/${newGameKey}`] = {
			gameID: newGameId,
			gameMode,
			playersOrder: this.addGamePlayers(gameMode, players),
			status: GAME_STATUS.ACTIVE
		};
		updates[`/leagueGamesSummary/_${leagueID}/${newGameKey}`] = {
			...gameTpl.gameSummary
		};
		// In the same update as the game, so nobody can start another one in between.
		updates[`/leagues/list/_${leagueID}/blockedBy`] = null;

		fire.database()
			.ref()
			.update(updates, error => {
				this.stopStarting();

				if (!error) {
					this.setState({ menuSelected: `${newGameId}` });
					history.push(`${match.url}${routes.GAME}/${newGameId}`);
				} else {
					console.error(error);
					message.warning('One of the players is blocking!!');
				}
			});
	};

	private addGamePlayers(gameMode: GameMode, players?: IPlayer[]) {
		return players && gameMode === 'remote' ? shufflePlayers(players) : null;
	}

	private canStartGame() {
		const { leagueGames, gamesLoaded } = this.state;
		const lastGame = leagueGames[leagueGames.length - 1];

		return gamesLoaded && !this.isStarting() && (!lastGame || lastGame.status === GAME_STATUS.FINISHED);
	}

	// From the database, because the state can be behind.
	private async getLastGame() {
		const games: any[] = Object.values((await this.leagueGamesRef.once('value')).val() || {});
		const gameID = Math.max(0, ...games.map(game => game.gameID));
		const lastGame = games.find(game => game.gameID === gameID);

		return { gameID, isFinished: !lastGame || lastGame.status === GAME_STATUS.FINISHED };
	}
}

const authCondition = (authUser: UserContext) => !!authUser;

export default withAuthorization<ILeagueProps>(authCondition)(League);
