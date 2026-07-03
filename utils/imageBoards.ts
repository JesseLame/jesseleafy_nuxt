import type { BoardItemWithIdea } from '~/types/board';
import { ideaHasVisualMedia } from '~/utils/boardIdeaImages';

function getBoardItemTimestamp(boardItem: BoardItemWithIdea) {
	const createdAt = Date.parse(boardItem.created_at || '');

	if (Number.isNaN(createdAt)) {
		return 0;
	}

	return createdAt;
}

export function sortImageBoardItemsNewestFirst(boardItems: BoardItemWithIdea[]) {
	return [...boardItems].sort((left, right) => {
		const timeDifference = getBoardItemTimestamp(right) - getBoardItemTimestamp(left);

		if (timeDifference !== 0) {
			return timeDifference;
		}

		return Number(right.z_index ?? 0) - Number(left.z_index ?? 0);
	});
}

export function getImageBoardPreviewItems(boardItems: BoardItemWithIdea[], limit = 4) {
	const sortedBoardItems = sortImageBoardItemsNewestFirst(boardItems);
	const visualItems = sortedBoardItems.filter((boardItem) => ideaHasVisualMedia(boardItem.idea));

	if (visualItems.length) {
		return visualItems.slice(0, limit);
	}

	return sortedBoardItems.slice(0, limit);
}

export function getImageBoardPinCount(boardItems: BoardItemWithIdea[]) {
	return boardItems.filter((boardItem) => Boolean(boardItem.idea)).length;
}
