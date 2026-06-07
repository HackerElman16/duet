/**
 * Tree: hierarchical file/directory display.
 */

import React from 'react';
import { Box, Text } from 'ink';
import { getTheme } from '../theme/index.js';

export interface TreeNode {
  name: string;
  type: 'file' | 'dir';
  children?: TreeNode[];
  meta?: string;
  expanded?: boolean;
}

export interface TreeProps {
  root: TreeNode;
  depth?: number;
  onToggle?: (path: string) => void;
  selectedPath?: string;
}

const ICONS = {
  file: ' ',
  dir: '▸',
  dirOpen: '▾',
};

export const Tree: React.FC<TreeProps> = ({ root, depth = 0, onToggle, selectedPath }) => {
  const theme = getTheme('duet');
  return (
    <Box flexDirection="column">
      {renderNode(root, '', depth, onToggle, selectedPath, theme.palette.accent)}
    </Box>
  );
};

function renderNode(
  node: TreeNode,
  prefix: string,
  depth: number,
  onToggle: ((p: string) => void) | undefined,
  selectedPath: string | undefined,
  accent: string,
  isLast: boolean = true,
  path: string = '',
): React.ReactNode {
  const fullPath = path + '/' + node.name;
  const isSelected = selectedPath === fullPath;
  const branch = depth === 0 ? '' : prefix + (isLast ? '└─ ' : '├─ ');
  const icon = node.type === 'dir' ? (node.expanded ? ICONS.dirOpen : ICONS.dir) : ICONS.file;
  const handle = onToggle ? () => onToggle(fullPath) : undefined;
  return (
    <Box key={fullPath}>
      <Text>
        {branch}
        <Text color={isSelected ? accent : undefined}>{icon} </Text>
        <Text color={node.type === 'dir' ? accent : undefined}>{node.name}</Text>
        {node.meta ? <Text dimColor> {node.meta}</Text> : null}
      </Text>
      {node.children && node.expanded ? (
        <Box flexDirection="column" marginLeft={depth + 2}>
          {node.children.map((c, i) =>
            renderNode(
              c,
              prefix + (depth === 0 ? '' : isLast ? '   ' : '│  '),
              depth + 1,
              onToggle,
              selectedPath,
              accent,
              i === node.children!.length - 1,
              fullPath,
            ),
          )}
        </Box>
      ) : null}
    </Box>
  );
}
