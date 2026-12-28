import React from 'react';
import { Button } from 'antd';
import './Pad.scss';

interface NumbersPadProps {
  disabled?: boolean;
  disabledNumber?: number;
  onSelect: (value: number) => void;
}

const NUMBERS = Array.from({ length: 14 }, (_, i) => i);

const NumbersPad: React.FC<NumbersPadProps> = ({ disabled, disabledNumber, onSelect }) => (
  <div className="dial-pad">
    {NUMBERS.map((num) => (
      <Button key={num} onClick={() => onSelect(num)} disabled={disabled || disabledNumber === num}>
        {num}
      </Button>
    ))}
  </div>
);

export default NumbersPad;
