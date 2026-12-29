import DeleteOutline from '@mui/icons-material/DeleteOutlined';
import { IconButton, Tooltip, type IconButtonProps } from '@mui/material';

/**
 * 표·목록 행의 삭제 아이콘 버튼.
 * disabled를 넘기는 곳은 비활성일 때도 툴팁이 뜨도록 span으로 감싼다
 */
export function DeleteIconButton({
  label,
  title = '삭제',
  onClick,
  disabled,
  sx,
}: {
  /** 버튼의 접근성 이름 (어느 행인지) */
  label: string;
  /** 툴팁 */
  title?: string;
  onClick: () => void;
  disabled?: boolean;
  sx?: IconButtonProps['sx'];
}) {
  const button = (
    <IconButton size="small" aria-label={label} disabled={disabled} onClick={onClick} sx={sx}>
      <DeleteOutline fontSize="small" />
    </IconButton>
  );
  return <Tooltip title={title}>{disabled === undefined ? button : <span>{button}</span>}</Tooltip>;
}
