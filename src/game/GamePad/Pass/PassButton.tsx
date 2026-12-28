import React from 'react';
import { Button } from 'antd';
import { ForwardOutlined } from '@ant-design/icons';

import './Pass.scss';

interface PassButtonProps {
	checked: boolean;
	onChange: () => void;
}

const PassButton: React.FC<PassButtonProps> = ({ checked, onChange }) => {
	return (
		<Button className="pass-btn" icon={<ForwardOutlined />} onClick={onChange}>
			{checked ? 'Unpass' : 'Pass'}
		</Button>
	);
};

export default PassButton;
