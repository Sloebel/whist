import React, { useState } from 'react';
import { Modal } from 'antd';
import { IBasicDialogProps } from './Dialog';
import { THEMES, chooseTheme, getSavedTheme } from '../style/themes';
import './ThemeDialog.scss';

const ThemeDialog: React.FC<IBasicDialogProps> = ({ visible, onAfterClose }) => {
	const [showDialog, setShowDialog] = useState(visible);
	const [current, setCurrent] = useState(getSavedTheme);

	const choose = (id: string) => {
		chooseTheme(id);
		setCurrent(id);
	};

	return (
		<Modal
			title="Theme"
			visible={showDialog}
			width="340px"
			footer={null}
			onCancel={() => setShowDialog(false)}
			afterClose={() => onAfterClose?.()}
		>
			{THEMES.map(({ id, name }) => (
				<label key={id} className={`theme-option ${id === current ? 'selected' : ''}`}>
					<input type="radio" name="theme" checked={id === current} onChange={() => choose(id)} />
					{/* data-theme gives the preview the colours of its own theme */}
					<span className="theme-preview" data-theme={id} aria-hidden="true">
						<span className="preview-seat" />
						<span className="preview-action" />
					</span>
					{name}
				</label>
			))}
		</Modal>
	);
};

export default ThemeDialog;
