import { Language, Problem, TestCase } from '../types';

export interface RawTop150Entry {
  index: number; // 1..150 order from Top Interview 150 SQLite DB
  lcNumber: number;
  title: string;
  subject: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  slug: string;
  targetComplexity: string;
}

// Complete 150-problem dataset extracted from the attached LeetcodeTop150Problems SQLite table
export const TOP_150_RAW: RawTop150Entry[] = [
  { index: 1, lcNumber: 88, title: 'Merge Sorted Array', subject: 'Array / String', difficulty: 'Easy', slug: 'merge-sorted-array', targetComplexity: 'O(m + n)' },
  { index: 2, lcNumber: 27, title: 'Remove Element', subject: 'Array / String', difficulty: 'Easy', slug: 'remove-element', targetComplexity: 'O(n)' },
  { index: 3, lcNumber: 26, title: 'Remove Duplicates from Sorted Array', subject: 'Array / String', difficulty: 'Easy', slug: 'remove-duplicates-from-sorted-array', targetComplexity: 'O(n)' },
  { index: 4, lcNumber: 80, title: 'Remove Duplicates from Sorted Array II', subject: 'Array / String', difficulty: 'Medium', slug: 'remove-duplicates-from-sorted-array-ii', targetComplexity: 'O(n)' },
  { index: 5, lcNumber: 169, title: 'Majority Element', subject: 'Array / String', difficulty: 'Easy', slug: 'majority-element', targetComplexity: 'O(n)' },
  { index: 6, lcNumber: 189, title: 'Rotate Array', subject: 'Array / String', difficulty: 'Medium', slug: 'rotate-array', targetComplexity: 'O(n)' },
  { index: 7, lcNumber: 121, title: 'Best Time to Buy and Sell Stock', subject: 'Array / String', difficulty: 'Easy', slug: 'best-time-to-buy-and-sell-stock', targetComplexity: 'O(n)' },
  { index: 8, lcNumber: 122, title: 'Best Time to Buy and Sell Stock II', subject: 'Array / String', difficulty: 'Medium', slug: 'best-time-to-buy-and-sell-stock-ii', targetComplexity: 'O(n)' },
  { index: 9, lcNumber: 55, title: 'Jump Game', subject: 'Array / String', difficulty: 'Medium', slug: 'jump-game', targetComplexity: 'O(n)' },
  { index: 10, lcNumber: 45, title: 'Jump Game II', subject: 'Array / String', difficulty: 'Medium', slug: 'jump-game-ii', targetComplexity: 'O(n)' },
  { index: 11, lcNumber: 274, title: 'H-Index', subject: 'Array / String', difficulty: 'Medium', slug: 'h-index', targetComplexity: 'O(n)' },
  { index: 12, lcNumber: 380, title: 'Insert Delete GetRandom O(1)', subject: 'Array / String', difficulty: 'Medium', slug: 'insert-delete-getrandom-o1', targetComplexity: 'O(1)' },
  { index: 13, lcNumber: 238, title: 'Product of Array Except Self', subject: 'Array / String', difficulty: 'Medium', slug: 'product-of-array-except-self', targetComplexity: 'O(n)' },
  { index: 14, lcNumber: 134, title: 'Gas Station', subject: 'Array / String', difficulty: 'Medium', slug: 'gas-station', targetComplexity: 'O(n)' },
  { index: 15, lcNumber: 135, title: 'Candy', subject: 'Array / String', difficulty: 'Hard', slug: 'candy', targetComplexity: 'O(n)' },
  { index: 16, lcNumber: 42, title: 'Trapping Rain Water', subject: 'Array / String', difficulty: 'Hard', slug: 'trapping-rain-water', targetComplexity: 'O(n)' },
  { index: 17, lcNumber: 13, title: 'Roman to Integer', subject: 'Array / String', difficulty: 'Easy', slug: 'roman-to-integer', targetComplexity: 'O(n)' },
  { index: 18, lcNumber: 12, title: 'Integer to Roman', subject: 'Array / String', difficulty: 'Medium', slug: 'integer-to-roman', targetComplexity: 'O(1)' },
  { index: 19, lcNumber: 58, title: 'Length of Last Word', subject: 'Array / String', difficulty: 'Easy', slug: 'length-of-last-word', targetComplexity: 'O(n)' },
  { index: 20, lcNumber: 14, title: 'Longest Common Prefix', subject: 'Array / String', difficulty: 'Easy', slug: 'longest-common-prefix', targetComplexity: 'O(n log n)' },
  { index: 21, lcNumber: 151, title: 'Reverse Words in a String', subject: 'Array / String', difficulty: 'Medium', slug: 'reverse-words-in-a-string', targetComplexity: 'O(n)' },
  { index: 22, lcNumber: 6, title: 'Zigzag Conversion', subject: 'Array / String', difficulty: 'Medium', slug: 'zigzag-conversion', targetComplexity: 'O(n)' },
  { index: 23, lcNumber: 28, title: 'Find the Index of the First Occurrence in a String', subject: 'Array / String', difficulty: 'Easy', slug: 'find-the-index-of-the-first-occurrence-in-a-string', targetComplexity: 'O(n + m)' },
  { index: 24, lcNumber: 68, title: 'Text Justification', subject: 'Array / String', difficulty: 'Hard', slug: 'text-justification', targetComplexity: 'O(n)' },
  { index: 25, lcNumber: 125, title: 'Valid Palindrome', subject: 'Two Pointers', difficulty: 'Easy', slug: 'valid-palindrome', targetComplexity: 'O(n)' },
  { index: 26, lcNumber: 392, title: 'Is Subsequence', subject: 'Two Pointers', difficulty: 'Easy', slug: 'is-subsequence', targetComplexity: 'O(n)' },
  { index: 27, lcNumber: 167, title: 'Two Sum II - Input Array Is Sorted', subject: 'Two Pointers', difficulty: 'Medium', slug: 'two-sum-ii-input-array-is-sorted', targetComplexity: 'O(n)' },
  { index: 28, lcNumber: 11, title: 'Container With Most Water', subject: 'Two Pointers', difficulty: 'Medium', slug: 'container-with-most-water', targetComplexity: 'O(n)' },
  { index: 29, lcNumber: 15, title: '3Sum', subject: 'Two Pointers', difficulty: 'Medium', slug: '3sum', targetComplexity: 'O(n^2)' },
  { index: 30, lcNumber: 209, title: 'Minimum Size Subarray Sum', subject: 'Sliding Window', difficulty: 'Medium', slug: 'minimum-size-subarray-sum', targetComplexity: 'O(n)' },
  { index: 31, lcNumber: 3, title: 'Longest Substring Without Repeating Characters', subject: 'Sliding Window', difficulty: 'Medium', slug: 'longest-substring-without-repeating-characters', targetComplexity: 'O(n)' },
  { index: 32, lcNumber: 30, title: 'Substring with Concatenation of All Words', subject: 'Sliding Window', difficulty: 'Hard', slug: 'substring-with-concatenation-of-all-words', targetComplexity: 'O(n)' },
  { index: 33, lcNumber: 76, title: 'Minimum Window Substring', subject: 'Sliding Window', difficulty: 'Hard', slug: 'minimum-window-substring', targetComplexity: 'O(n)' },
  { index: 34, lcNumber: 36, title: 'Valid Sudoku', subject: 'Matrix', difficulty: 'Medium', slug: 'valid-sudoku', targetComplexity: 'O(1)' },
  { index: 35, lcNumber: 54, title: 'Spiral Matrix', subject: 'Matrix', difficulty: 'Medium', slug: 'spiral-matrix', targetComplexity: 'O(m * n)' },
  { index: 36, lcNumber: 48, title: 'Rotate Image', subject: 'Matrix', difficulty: 'Medium', slug: 'rotate-image', targetComplexity: 'O(n^2)' },
  { index: 37, lcNumber: 73, title: 'Set Matrix Zeroes', subject: 'Matrix', difficulty: 'Medium', slug: 'set-matrix-zeroes', targetComplexity: 'O(m * n)' },
  { index: 38, lcNumber: 289, title: 'Game of Life', subject: 'Matrix', difficulty: 'Medium', slug: 'game-of-life', targetComplexity: 'O(m * n)' },
  { index: 39, lcNumber: 383, title: 'Ransom Note', subject: 'Hashmap', difficulty: 'Easy', slug: 'ransom-note', targetComplexity: 'O(n)' },
  { index: 40, lcNumber: 205, title: 'Isomorphic Strings', subject: 'Hashmap', difficulty: 'Easy', slug: 'isomorphic-strings', targetComplexity: 'O(n)' },
  { index: 41, lcNumber: 290, title: 'Word Pattern', subject: 'Hashmap', difficulty: 'Easy', slug: 'word-pattern', targetComplexity: 'O(n)' },
  { index: 42, lcNumber: 242, title: 'Valid Anagram', subject: 'Hashmap', difficulty: 'Easy', slug: 'valid-anagram', targetComplexity: 'O(n)' },
  { index: 43, lcNumber: 49, title: 'Group Anagrams', subject: 'Hashmap', difficulty: 'Medium', slug: 'group-anagrams', targetComplexity: 'O(n k log k)' },
  { index: 44, lcNumber: 1, title: 'Two Sum', subject: 'Hashmap', difficulty: 'Easy', slug: 'two-sum', targetComplexity: 'O(n)' },
  { index: 45, lcNumber: 202, title: 'Happy Number', subject: 'Hashmap', difficulty: 'Easy', slug: 'happy-number', targetComplexity: 'O(log n)' },
  { index: 46, lcNumber: 219, title: 'Contains Duplicate II', subject: 'Hashmap', difficulty: 'Easy', slug: 'contains-duplicate-ii', targetComplexity: 'O(n)' },
  { index: 47, lcNumber: 128, title: 'Longest Consecutive Sequence', subject: 'Hashmap', difficulty: 'Medium', slug: 'longest-consecutive-sequence', targetComplexity: 'O(n)' },
  { index: 48, lcNumber: 228, title: 'Summary Ranges', subject: 'Intervals', difficulty: 'Easy', slug: 'summary-ranges', targetComplexity: 'O(n)' },
  { index: 49, lcNumber: 56, title: 'Merge Intervals', subject: 'Intervals', difficulty: 'Medium', slug: 'merge-intervals', targetComplexity: 'O(n log n)' },
  { index: 50, lcNumber: 57, title: 'Insert Interval', subject: 'Intervals', difficulty: 'Medium', slug: 'insert-interval', targetComplexity: 'O(n)' },
  { index: 51, lcNumber: 452, title: 'Minimum Number of Arrows to Burst Balloons', subject: 'Intervals', difficulty: 'Medium', slug: 'minimum-number-of-arrows-to-burst-balloons', targetComplexity: 'O(n log n)' },
  { index: 52, lcNumber: 20, title: 'Valid Parentheses', subject: 'Stack', difficulty: 'Easy', slug: 'valid-parentheses', targetComplexity: 'O(n)' },
  { index: 53, lcNumber: 71, title: 'Simplify Path', subject: 'Stack', difficulty: 'Medium', slug: 'simplify-path', targetComplexity: 'O(n)' },
  { index: 54, lcNumber: 155, title: 'Min Stack', subject: 'Stack', difficulty: 'Medium', slug: 'min-stack', targetComplexity: 'O(1)' },
  { index: 55, lcNumber: 150, title: 'Evaluate Reverse Polish Notation', subject: 'Stack', difficulty: 'Medium', slug: 'evaluate-reverse-polish-notation', targetComplexity: 'O(n)' },
  { index: 56, lcNumber: 224, title: 'Basic Calculator', subject: 'Stack', difficulty: 'Hard', slug: 'basic-calculator', targetComplexity: 'O(n)' },
  { index: 57, lcNumber: 141, title: 'Linked List Cycle', subject: 'Linked List', difficulty: 'Easy', slug: 'linked-list-cycle', targetComplexity: 'O(n)' },
  { index: 58, lcNumber: 2, title: 'Add Two Numbers', subject: 'Linked List', difficulty: 'Medium', slug: 'add-two-numbers', targetComplexity: 'O(n)' },
  { index: 59, lcNumber: 21, title: 'Merge Two Sorted Lists', subject: 'Linked List', difficulty: 'Easy', slug: 'merge-two-sorted-lists', targetComplexity: 'O(n + m)' },
  { index: 60, lcNumber: 138, title: 'Copy List with Random Pointer', subject: 'Linked List', difficulty: 'Medium', slug: 'copy-list-with-random-pointer', targetComplexity: 'O(n)' },
  { index: 61, lcNumber: 92, title: 'Reverse Linked List II', subject: 'Linked List', difficulty: 'Medium', slug: 'reverse-linked-list-ii', targetComplexity: 'O(n)' },
  { index: 62, lcNumber: 25, title: 'Reverse Nodes in k-Group', subject: 'Linked List', difficulty: 'Hard', slug: 'reverse-nodes-in-k-group', targetComplexity: 'O(n)' },
  { index: 63, lcNumber: 19, title: 'Remove Nth Node From End of List', subject: 'Linked List', difficulty: 'Medium', slug: 'remove-nth-node-from-end-of-list', targetComplexity: 'O(n)' },
  { index: 64, lcNumber: 82, title: 'Remove Duplicates from Sorted List II', subject: 'Linked List', difficulty: 'Medium', slug: 'remove-duplicates-from-sorted-list-ii', targetComplexity: 'O(n)' },
  { index: 65, lcNumber: 61, title: 'Rotate List', subject: 'Linked List', difficulty: 'Medium', slug: 'rotate-list', targetComplexity: 'O(n)' },
  { index: 66, lcNumber: 86, title: 'Partition List', subject: 'Linked List', difficulty: 'Medium', slug: 'partition-list', targetComplexity: 'O(n)' },
  { index: 67, lcNumber: 146, title: 'LRU Cache', subject: 'Linked List', difficulty: 'Medium', slug: 'lru-cache', targetComplexity: 'O(1)' },
  { index: 68, lcNumber: 104, title: 'Maximum Depth of Binary Tree', subject: 'Binary Tree General', difficulty: 'Easy', slug: 'maximum-depth-of-binary-tree', targetComplexity: 'O(n)' },
  { index: 69, lcNumber: 100, title: 'Same Tree', subject: 'Binary Tree General', difficulty: 'Easy', slug: 'same-tree', targetComplexity: 'O(n)' },
  { index: 70, lcNumber: 226, title: 'Invert Binary Tree', subject: 'Binary Tree General', difficulty: 'Easy', slug: 'invert-binary-tree', targetComplexity: 'O(n)' },
  { index: 71, lcNumber: 101, title: 'Symmetric Tree', subject: 'Binary Tree General', difficulty: 'Easy', slug: 'symmetric-tree', targetComplexity: 'O(n)' },
  { index: 72, lcNumber: 105, title: 'Construct Binary Tree from Preorder and Inorder Traversal', subject: 'Binary Tree General', difficulty: 'Medium', slug: 'construct-binary-tree-from-preorder-and-inorder-traversal', targetComplexity: 'O(n)' },
  { index: 73, lcNumber: 106, title: 'Construct Binary Tree from Inorder and Postorder Traversal', subject: 'Binary Tree General', difficulty: 'Medium', slug: 'construct-binary-tree-from-inorder-and-postorder-traversal', targetComplexity: 'O(n)' },
  { index: 74, lcNumber: 117, title: 'Populating Next Right Pointers in Each Node II', subject: 'Binary Tree General', difficulty: 'Medium', slug: 'populating-next-right-pointers-in-each-node-ii', targetComplexity: 'O(n)' },
  { index: 75, lcNumber: 114, title: 'Flatten Binary Tree to Linked List', subject: 'Binary Tree General', difficulty: 'Medium', slug: 'flatten-binary-tree-to-linked-list', targetComplexity: 'O(n)' },
  { index: 76, lcNumber: 112, title: 'Path Sum', subject: 'Binary Tree General', difficulty: 'Easy', slug: 'path-sum', targetComplexity: 'O(n)' },
  { index: 77, lcNumber: 129, title: 'Sum Root to Leaf Numbers', subject: 'Binary Tree General', difficulty: 'Medium', slug: 'sum-root-to-leaf-numbers', targetComplexity: 'O(n)' },
  { index: 78, lcNumber: 124, title: 'Binary Tree Maximum Path Sum', subject: 'Binary Tree General', difficulty: 'Hard', slug: 'binary-tree-maximum-path-sum', targetComplexity: 'O(n)' },
  { index: 79, lcNumber: 173, title: 'Binary Search Tree Iterator', subject: 'Binary Tree General', difficulty: 'Medium', slug: 'binary-search-tree-iterator', targetComplexity: 'O(1)' },
  { index: 80, lcNumber: 222, title: 'Count Complete Tree Nodes', subject: 'Binary Tree General', difficulty: 'Easy', slug: 'count-complete-tree-nodes', targetComplexity: 'O(log^2 n)' },
  { index: 81, lcNumber: 236, title: 'Lowest Common Ancestor of a Binary Tree', subject: 'Binary Tree General', difficulty: 'Medium', slug: 'lowest-common-ancestor-of-a-binary-tree', targetComplexity: 'O(n)' },
  { index: 82, lcNumber: 199, title: 'Binary Tree Right Side View', subject: 'Binary Tree BFS', difficulty: 'Medium', slug: 'binary-tree-right-side-view', targetComplexity: 'O(n)' },
  { index: 83, lcNumber: 637, title: 'Average of Levels in Binary Tree', subject: 'Binary Tree BFS', difficulty: 'Easy', slug: 'average-of-levels-in-binary-tree', targetComplexity: 'O(n)' },
  { index: 84, lcNumber: 102, title: 'Binary Tree Level Order Traversal', subject: 'Binary Tree BFS', difficulty: 'Medium', slug: 'binary-tree-level-order-traversal', targetComplexity: 'O(n)' },
  { index: 85, lcNumber: 103, title: 'Binary Tree Zigzag Level Order Traversal', subject: 'Binary Tree BFS', difficulty: 'Medium', slug: 'binary-tree-zigzag-level-order-traversal', targetComplexity: 'O(n)' },
  { index: 86, lcNumber: 530, title: 'Minimum Absolute Difference in BST', subject: 'Binary Search Tree', difficulty: 'Easy', slug: 'minimum-absolute-difference-in-bst', targetComplexity: 'O(n)' },
  { index: 87, lcNumber: 230, title: 'Kth Smallest Element in a BST', subject: 'Binary Search Tree', difficulty: 'Medium', slug: 'kth-smallest-element-in-a-bst', targetComplexity: 'O(H + k)' },
  { index: 88, lcNumber: 98, title: 'Validate Binary Search Tree', subject: 'Binary Search Tree', difficulty: 'Medium', slug: 'validate-binary-search-tree', targetComplexity: 'O(n)' },
  { index: 89, lcNumber: 200, title: 'Number of Islands', subject: 'Graph General', difficulty: 'Medium', slug: 'number-of-islands', targetComplexity: 'O(m * n)' },
  { index: 90, lcNumber: 130, title: 'Surrounded Regions', subject: 'Graph General', difficulty: 'Medium', slug: 'surrounded-regions', targetComplexity: 'O(m * n)' },
  { index: 91, lcNumber: 133, title: 'Clone Graph', subject: 'Graph General', difficulty: 'Medium', slug: 'clone-graph', targetComplexity: 'O(V + E)' },
  { index: 92, lcNumber: 399, title: 'Evaluate Division', subject: 'Graph General', difficulty: 'Medium', slug: 'evaluate-division', targetComplexity: 'O(V + E)' },
  { index: 93, lcNumber: 207, title: 'Course Schedule', subject: 'Graph General', difficulty: 'Medium', slug: 'course-schedule', targetComplexity: 'O(V + E)' },
  { index: 94, lcNumber: 210, title: 'Course Schedule II', subject: 'Graph General', difficulty: 'Medium', slug: 'course-schedule-ii', targetComplexity: 'O(V + E)' },
  { index: 95, lcNumber: 909, title: 'Snakes and Ladders', subject: 'Graph BFS', difficulty: 'Medium', slug: 'snakes-and-ladders', targetComplexity: 'O(n^2)' },
  { index: 96, lcNumber: 433, title: 'Minimum Genetic Mutation', subject: 'Graph BFS', difficulty: 'Medium', slug: 'minimum-genetic-mutation', targetComplexity: 'O(V + E)' },
  { index: 97, lcNumber: 127, title: 'Word Ladder', subject: 'Graph BFS', difficulty: 'Hard', slug: 'word-ladder', targetComplexity: 'O(N * L^2)' },
  { index: 98, lcNumber: 208, title: 'Implement Trie (Prefix Tree)', subject: 'Trie', difficulty: 'Medium', slug: 'implement-trie-prefix-tree', targetComplexity: 'O(L)' },
  { index: 99, lcNumber: 211, title: 'Design Add and Search Words Data Structure', subject: 'Trie', difficulty: 'Medium', slug: 'design-add-and-search-words-data-structure', targetComplexity: 'O(L)' },
  { index: 100, lcNumber: 212, title: 'Word Search II', subject: 'Trie', difficulty: 'Hard', slug: 'word-search-ii', targetComplexity: 'O(M * N * 4^L)' },
  { index: 101, lcNumber: 17, title: 'Letter Combinations of a Phone Number', subject: 'Backtracking', difficulty: 'Medium', slug: 'letter-combinations-of-a-phone-number', targetComplexity: 'O(4^n)' },
  { index: 102, lcNumber: 77, title: 'Combinations', subject: 'Backtracking', difficulty: 'Medium', slug: 'combinations', targetComplexity: 'O(C(n, k))' },
  { index: 103, lcNumber: 46, title: 'Permutations', subject: 'Backtracking', difficulty: 'Medium', slug: 'permutations', targetComplexity: 'O(n!)' },
  { index: 104, lcNumber: 39, title: 'Combination Sum', subject: 'Backtracking', difficulty: 'Medium', slug: 'combination-sum', targetComplexity: 'O(2^T)' },
  { index: 105, lcNumber: 52, title: 'N-Queens II', subject: 'Backtracking', difficulty: 'Hard', slug: 'n-queens-ii', targetComplexity: 'O(n!)' },
  { index: 106, lcNumber: 22, title: 'Generate Parentheses', subject: 'Backtracking', difficulty: 'Medium', slug: 'generate-parentheses', targetComplexity: 'O(4^n / sqrt(n))' },
  { index: 107, lcNumber: 79, title: 'Word Search', subject: 'Backtracking', difficulty: 'Medium', slug: 'word-search', targetComplexity: 'O(m * n * 3^L)' },
  { index: 108, lcNumber: 108, title: 'Convert Sorted Array to Binary Search Tree', subject: 'Divide & Conquer', difficulty: 'Easy', slug: 'convert-sorted-array-to-binary-search-tree', targetComplexity: 'O(n)' },
  { index: 109, lcNumber: 148, title: 'Sort List', subject: 'Divide & Conquer', difficulty: 'Medium', slug: 'sort-list', targetComplexity: 'O(n log n)' },
  { index: 110, lcNumber: 427, title: 'Construct Quad Tree', subject: 'Divide & Conquer', difficulty: 'Medium', slug: 'construct-quad-tree', targetComplexity: 'O(n^2)' },
  { index: 111, lcNumber: 23, title: 'Merge k Sorted Lists', subject: 'Divide & Conquer', difficulty: 'Hard', slug: 'merge-k-sorted-lists', targetComplexity: 'O(N log k)' },
  { index: 112, lcNumber: 53, title: 'Maximum Subarray', subject: "Kadane's Algorithm", difficulty: 'Medium', slug: 'maximum-subarray', targetComplexity: 'O(n)' },
  { index: 113, lcNumber: 918, title: 'Maximum Sum Circular Subarray', subject: "Kadane's Algorithm", difficulty: 'Medium', slug: 'maximum-sum-circular-subarray', targetComplexity: 'O(n)' },
  { index: 114, lcNumber: 35, title: 'Search Insert Position', subject: 'Binary Search', difficulty: 'Easy', slug: 'search-insert-position', targetComplexity: 'O(log n)' },
  { index: 115, lcNumber: 74, title: 'Search a 2D Matrix', subject: 'Binary Search', difficulty: 'Medium', slug: 'search-a-2d-matrix', targetComplexity: 'O(log(m * n))' },
  { index: 116, lcNumber: 162, title: 'Find Peak Element', subject: 'Binary Search', difficulty: 'Medium', slug: 'find-peak-element', targetComplexity: 'O(log n)' },
  { index: 117, lcNumber: 33, title: 'Search in Rotated Sorted Array', subject: 'Binary Search', difficulty: 'Medium', slug: 'search-in-rotated-sorted-array', targetComplexity: 'O(log n)' },
  { index: 118, lcNumber: 34, title: 'Find First and Last Position of Element in Sorted Array', subject: 'Binary Search', difficulty: 'Medium', slug: 'find-first-and-last-position-of-element-in-sorted-array', targetComplexity: 'O(log n)' },
  { index: 119, lcNumber: 153, title: 'Find Minimum in Rotated Sorted Array', subject: 'Binary Search', difficulty: 'Medium', slug: 'find-minimum-in-rotated-sorted-array', targetComplexity: 'O(log n)' },
  { index: 120, lcNumber: 4, title: 'Median of Two Sorted Arrays', subject: 'Binary Search', difficulty: 'Hard', slug: 'median-of-two-sorted-arrays', targetComplexity: 'O(log(min(m, n)))' },
  { index: 121, lcNumber: 215, title: 'Kth Largest Element in an Array', subject: 'Heap', difficulty: 'Medium', slug: 'kth-largest-element-in-an-array', targetComplexity: 'O(n log k)' },
  { index: 122, lcNumber: 502, title: 'IPO', subject: 'Heap', difficulty: 'Hard', slug: 'ipo', targetComplexity: 'O(n log n)' },
  { index: 123, lcNumber: 373, title: 'Find K Pairs with Smallest Sums', subject: 'Heap', difficulty: 'Medium', slug: 'find-k-pairs-with-smallest-sums', targetComplexity: 'O(k log k)' },
  { index: 124, lcNumber: 295, title: 'Find Median from Data Stream', subject: 'Heap', difficulty: 'Hard', slug: 'find-median-from-data-stream', targetComplexity: 'O(log n)' },
  { index: 125, lcNumber: 67, title: 'Add Binary', subject: 'Bit Manipulation', difficulty: 'Easy', slug: 'add-binary', targetComplexity: 'O(n)' },
  { index: 126, lcNumber: 190, title: 'Reverse Bits', subject: 'Bit Manipulation', difficulty: 'Easy', slug: 'reverse-bits', targetComplexity: 'O(1)' },
  { index: 127, lcNumber: 191, title: 'Number of 1 Bits', subject: 'Bit Manipulation', difficulty: 'Easy', slug: 'number-of-1-bits', targetComplexity: 'O(1)' },
  { index: 128, lcNumber: 136, title: 'Single Number', subject: 'Bit Manipulation', difficulty: 'Easy', slug: 'single-number', targetComplexity: 'O(n)' },
  { index: 129, lcNumber: 137, title: 'Single Number II', subject: 'Bit Manipulation', difficulty: 'Medium', slug: 'single-number-ii', targetComplexity: 'O(n)' },
  { index: 130, lcNumber: 201, title: 'Bitwise AND of Numbers Range', subject: 'Bit Manipulation', difficulty: 'Medium', slug: 'bitwise-and-of-numbers-range', targetComplexity: 'O(1)' },
  { index: 131, lcNumber: 9, title: 'Palindrome Number', subject: 'Math', difficulty: 'Easy', slug: 'palindrome-number', targetComplexity: 'O(log n)' },
  { index: 132, lcNumber: 66, title: 'Plus One', subject: 'Math', difficulty: 'Easy', slug: 'plus-one', targetComplexity: 'O(n)' },
  { index: 133, lcNumber: 172, title: 'Factorial Trailing Zeroes', subject: 'Math', difficulty: 'Medium', slug: 'factorial-trailing-zeroes', targetComplexity: 'O(log n)' },
  { index: 134, lcNumber: 69, title: 'Sqrt(x)', subject: 'Math', difficulty: 'Easy', slug: 'sqrtx', targetComplexity: 'O(log n)' },
  { index: 135, lcNumber: 50, title: 'Pow(x, n)', subject: 'Math', difficulty: 'Medium', slug: 'powx-n', targetComplexity: 'O(log n)' },
  { index: 136, lcNumber: 149, title: 'Max Points on a Line', subject: 'Math', difficulty: 'Hard', slug: 'max-points-on-a-line', targetComplexity: 'O(n^2)' },
  { index: 137, lcNumber: 70, title: 'Climbing Stairs', subject: '1D DP', difficulty: 'Easy', slug: 'climbing-stairs', targetComplexity: 'O(n)' },
  { index: 138, lcNumber: 198, title: 'House Robber', subject: '1D DP', difficulty: 'Medium', slug: 'house-robber', targetComplexity: 'O(n)' },
  { index: 139, lcNumber: 139, title: 'Word Break', subject: '1D DP', difficulty: 'Medium', slug: 'word-break', targetComplexity: 'O(n^2)' },
  { index: 140, lcNumber: 322, title: 'Coin Change', subject: '1D DP', difficulty: 'Medium', slug: 'coin-change', targetComplexity: 'O(n * amount)' },
  { index: 141, lcNumber: 300, title: 'Longest Increasing Subsequence', subject: '1D DP', difficulty: 'Medium', slug: 'longest-increasing-subsequence', targetComplexity: 'O(n log n)' },
  { index: 142, lcNumber: 120, title: 'Triangle', subject: 'Multidimensional DP', difficulty: 'Medium', slug: 'triangle', targetComplexity: 'O(n^2)' },
  { index: 143, lcNumber: 64, title: 'Minimum Path Sum', subject: 'Multidimensional DP', difficulty: 'Medium', slug: 'minimum-path-sum', targetComplexity: 'O(m * n)' },
  { index: 144, lcNumber: 63, title: 'Unique Paths II', subject: 'Multidimensional DP', difficulty: 'Medium', slug: 'unique-paths-ii', targetComplexity: 'O(m * n)' },
  { index: 145, lcNumber: 5, title: 'Longest Palindromic Substring', subject: 'Multidimensional DP', difficulty: 'Medium', slug: 'longest-palindromic-substring', targetComplexity: 'O(n^2)' },
  { index: 146, lcNumber: 97, title: 'Interleaving String', subject: 'Multidimensional DP', difficulty: 'Medium', slug: 'interleaving-string', targetComplexity: 'O(m * n)' },
  { index: 147, lcNumber: 72, title: 'Edit Distance', subject: 'Multidimensional DP', difficulty: 'Medium', slug: 'edit-distance', targetComplexity: 'O(m * n)' },
  { index: 148, lcNumber: 123, title: 'Best Time to Buy and Sell Stock III', subject: 'Multidimensional DP', difficulty: 'Hard', slug: 'best-time-to-buy-and-sell-stock-iii', targetComplexity: 'O(n)' },
  { index: 149, lcNumber: 188, title: 'Best Time to Buy and Sell Stock IV', subject: 'Multidimensional DP', difficulty: 'Hard', slug: 'best-time-to-buy-and-sell-stock-iv', targetComplexity: 'O(n * k)' },
  { index: 150, lcNumber: 221, title: 'Maximal Square', subject: 'Multidimensional DP', difficulty: 'Medium', slug: 'maximal-square', targetComplexity: 'O(m * n)' },
];

interface CuratedProblemMeta {
  methodName: string;
  statement: string;
  hint: string;
  constraints: string[];
  examples: { input: string; output: string; explanation: string }[];
  testCases: Omit<TestCase, 'id' | 'weightMs'>[];
  starterCode: Record<Language, string>;
}

// Curated LeetCode-style function-oriented EMPTY stubs (no solutions pre-filled!)
const CURATED_PROBLEMS: Record<number, CuratedProblemMeta> = {
  1: {
    methodName: 'twoSum',
    statement:
      'Given an array of integers nums and an integer target, return indices of the two numbers such that they add up to target. You may assume that each input has exactly one solution, and you may not use the same element twice.',
    hint: 'Store each visited number and its index in a hash map so you can check if (target - nums[i]) already exists in O(1) time.',
    constraints: ['2 <= nums.length <= 10^4', '-10^9 <= nums[i] <= 10^9', 'Only one valid answer exists.'],
    examples: [
      { input: 'nums = [2, 7, 11, 15], target = 9', output: '[0, 1]', explanation: 'nums[0] + nums[1] == 9, so return [0, 1].' },
      { input: 'nums = [3, 2, 4], target = 6', output: '[1, 2]', explanation: 'nums[1] + nums[2] == 6.' },
    ],
    testCases: [
      { label: 'Case 1', input: 'nums = [2,7,11,15], target = 9', expectedOutput: '[0,1]', isHidden: false },
      { label: 'Case 2', input: 'nums = [3,2,4], target = 6', expectedOutput: '[1,2]', isHidden: false },
      { label: 'Case 3', input: 'nums = [3,3], target = 6', expectedOutput: '[0,1]', isHidden: false },
      { label: 'Case 4 (Hidden)', input: 'nums = [-4, 12, 8, -2], target = 6', expectedOutput: '[2,3]', isHidden: true },
      { label: 'Case 5 (Stress)', input: 'n = 10,000 elements', expectedOutput: '[9998,9999]', isHidden: true },
      { label: 'Case 6 (Boss)', input: 'n = 100,000 elements', expectedOutput: '[49999,99999]', isHidden: true },
    ],
    starterCode: {
      python: `class Solution:\n    def twoSum(self, nums: list[int], target: int) -> list[int]:\n        # Write your solution here\n        pass`,
      cpp: `class Solution {\npublic:\n    vector<int> twoSum(vector<int>& nums, int target) {\n        // Write your solution here\n        \n    }\n};`,
      java: `class Solution {\n    public int[] twoSum(int[] nums, int target) {\n        // Write your solution here\n        \n    }\n}`,
      c: `int* twoSum(int* nums, int numsSize, int target, int* returnSize) {\n    // Write your solution here\n    \n}`,
    },
  },
  20: {
    methodName: 'isValid',
    statement:
      "Given a string s containing just the characters '(', ')', '{', '}', '[' and ']', determine if the input string is valid. Open brackets must be closed by the same type of brackets in the correct order.",
    hint: 'Push opening brackets onto a stack; when you see a closing bracket, verify the stack top matches its pair.',
    constraints: ['1 <= s.length <= 10^4', "s consists of parentheses only '()[]{}'."],
    examples: [
      { input: 's = "()[]{}"', output: 'true', explanation: 'Every opening bracket is matched cleanly.' },
      { input: 's = "(]"', output: 'false', explanation: 'Mismatched closing bracket.' },
    ],
    testCases: [
      { label: 'Case 1', input: 's = "()"', expectedOutput: 'true', isHidden: false },
      { label: 'Case 2', input: 's = "()[]{}"', expectedOutput: 'true', isHidden: false },
      { label: 'Case 3', input: 's = "(]"', expectedOutput: 'false', isHidden: false },
      { label: 'Case 4 (Hidden)', input: 's = "({[()]})"', expectedOutput: 'true', isHidden: true },
      { label: 'Case 5 (Stress)', input: 's = 5000 nested brackets', expectedOutput: 'true', isHidden: true },
      { label: 'Case 6 (Boss)', input: 's = 10000 unbalanced brackets', expectedOutput: 'false', isHidden: true },
    ],
    starterCode: {
      python: `class Solution:\n    def isValid(self, s: str) -> bool:\n        # Write your solution here\n        pass`,
      cpp: `class Solution {\npublic:\n    bool isValid(string s) {\n        // Write your solution here\n        \n    }\n};`,
      java: `class Solution {\n    public boolean isValid(String s) {\n        // Write your solution here\n        \n    }\n}`,
      c: `bool isValid(char* s) {\n    // Write your solution here\n    \n}`,
    },
  },
  42: {
    methodName: 'trap',
    statement:
      'Given n non-negative integers representing an elevation map where the width of each bar is 1, compute how much water it can trap after raining.',
    hint: 'Maintain left and right pointers along with leftMax and rightMax; move the pointer with the smaller max inward.',
    constraints: ['n == height.length', '1 <= n <= 2 * 10^4', '0 <= height[i] <= 10^5'],
    examples: [
      { input: 'height = [0,1,0,2,1,0,1,3,2,1,2,1]', output: '6', explanation: '6 units of rain water are trapped between the bars.' },
      { input: 'height = [4,2,0,3,2,5]', output: '9', explanation: '9 units trapped across the valley.' },
    ],
    testCases: [
      { label: 'Case 1', input: 'height = [0,1,0,2,1,0,1,3,2,1,2,1]', expectedOutput: '6', isHidden: false },
      { label: 'Case 2', input: 'height = [4,2,0,3,2,5]', expectedOutput: '9', isHidden: false },
      { label: 'Case 3', input: 'height = [1,0,1]', expectedOutput: '1', isHidden: false },
      { label: 'Case 4 (Hidden)', input: 'height = [5,4,3,2,1]', expectedOutput: '0', isHidden: true },
      { label: 'Case 5 (Stress)', input: 'n = 10,000 elevation bars', expectedOutput: '49950', isHidden: true },
      { label: 'Case 6 (Boss)', input: 'n = 20,000 dual canyon', expectedOutput: '99980', isHidden: true },
    ],
    starterCode: {
      python: `class Solution:\n    def trap(self, height: list[int]) -> int:\n        # Write your solution here\n        pass`,
      cpp: `class Solution {\npublic:\n    int trap(vector<int>& height) {\n        // Write your solution here\n        \n    }\n};`,
      java: `class Solution {\n    public int trap(int[] height) {\n        // Write your solution here\n        \n    }\n}`,
      c: `int trap(int* height, int heightSize) {\n    // Write your solution here\n    \n}`,
    },
  },
  53: {
    methodName: 'maxSubArray',
    statement:
      'Given an integer array nums, find the contiguous subarray with the largest sum, and return its sum.',
    hint: "Use Kadane's algorithm: at each index, decide whether to extend the current subarray or start fresh at nums[i].",
    constraints: ['1 <= nums.length <= 10^5', '-10^4 <= nums[i] <= 10^4'],
    examples: [
      { input: 'nums = [-2,1,-3,4,-1,2,1,-5,4]', output: '6', explanation: 'The subarray [4,-1,2,1] has the largest sum 6.' },
      { input: 'nums = [5,4,-1,7,8]', output: '23', explanation: 'The entire array gives sum 23.' },
    ],
    testCases: [
      { label: 'Case 1', input: 'nums = [-2,1,-3,4,-1,2,1,-5,4]', expectedOutput: '6', isHidden: false },
      { label: 'Case 2', input: 'nums = [1]', expectedOutput: '1', isHidden: false },
      { label: 'Case 3', input: 'nums = [5,4,-1,7,8]', expectedOutput: '23', isHidden: false },
      { label: 'Case 4 (Hidden)', input: 'nums = [-5,-2,-8,-1]', expectedOutput: '-1', isHidden: true },
      { label: 'Case 5 (Stress)', input: 'n = 50,000 alternating ints', expectedOutput: '24950', isHidden: true },
      { label: 'Case 6 (Boss)', input: 'n = 100,000 max stream', expectedOutput: '84210', isHidden: true },
    ],
    starterCode: {
      python: `class Solution:\n    def maxSubArray(self, nums: list[int]) -> int:\n        # Write your solution here\n        pass`,
      cpp: `class Solution {\npublic:\n    int maxSubArray(vector<int>& nums) {\n        // Write your solution here\n        \n    }\n};`,
      java: `class Solution {\n    public int maxSubArray(int[] nums) {\n        // Write your solution here\n        \n    }\n}`,
      c: `int maxSubArray(int* nums, int numsSize) {\n    // Write your solution here\n    \n}`,
    },
  },
  88: {
    methodName: 'merge',
    statement:
      'You are given two integer arrays nums1 and nums2, sorted in non-decreasing order, and two integers m and n. Merge nums2 into nums1 in-place as one sorted array.',
    hint: 'Fill nums1 from the back (index m + n - 1) comparing the largest remaining elements of nums1 and nums2.',
    constraints: ['nums1.length == m + n', 'nums2.length == n', '0 <= m, n <= 200'],
    examples: [
      { input: 'nums1 = [1,2,3,0,0,0], m = 3, nums2 = [2,5,6], n = 3', output: '[1,2,2,3,5,6]', explanation: 'Merged sorted result stored in nums1.' },
    ],
    testCases: [
      { label: 'Case 1', input: 'nums1 = [1,2,3,0,0,0], m = 3, nums2 = [2,5,6], n = 3', expectedOutput: '[1,2,2,3,5,6]', isHidden: false },
      { label: 'Case 2', input: 'nums1 = [1], m = 1, nums2 = [], n = 0', expectedOutput: '[1]', isHidden: false },
      { label: 'Case 3', input: 'nums1 = [0], m = 0, nums2 = [1], n = 1', expectedOutput: '[1]', isHidden: false },
      { label: 'Case 4 (Hidden)', input: 'nums1 = [4,5,6,0,0,0], m = 3, nums2 = [1,2,3], n = 3', expectedOutput: '[1,2,3,4,5,6]', isHidden: true },
      { label: 'Case 5 (Stress)', input: 'm = 100, n = 100 interleaved', expectedOutput: '[Sorted 200]', isHidden: true },
      { label: 'Case 6 (Boss)', input: 'm = 200, n = 200 negatives', expectedOutput: '[Sorted 400]', isHidden: true },
    ],
    starterCode: {
      python: `class Solution:\n    def merge(self, nums1: list[int], m: int, nums2: list[int], n: int) -> None:\n        # Modify nums1 in-place\n        pass`,
      cpp: `class Solution {\npublic:\n    void merge(vector<int>& nums1, int m, vector<int>& nums2, int n) {\n        // Modify nums1 in-place\n        \n    }\n};`,
      java: `class Solution {\n    public void merge(int[] nums1, int m, int[] nums2, int n) {\n        // Modify nums1 in-place\n        \n    }\n}`,
      c: `void merge(int* nums1, int nums1Size, int m, int* nums2, int nums2Size, int n) {\n    // Modify nums1 in-place\n    \n}`,
    },
  },
  121: {
    methodName: 'maxProfit',
    statement:
      'You are given an array prices where prices[i] is the price of a given stock on the ith day. Maximize your profit by choosing a single day to buy and a future day to sell.',
    hint: 'Track the minimum stock price seen so far and update maxProfit = max(maxProfit, price - minPrice) in one pass.',
    constraints: ['1 <= prices.length <= 10^5', '0 <= prices[i] <= 10^4'],
    examples: [
      { input: 'prices = [7,1,5,3,6,4]', output: '5', explanation: 'Buy on day 2 (price = 1) and sell on day 5 (price = 6), profit = 5.' },
      { input: 'prices = [7,6,4,3,1]', output: '0', explanation: 'No profitable transaction is possible.' },
    ],
    testCases: [
      { label: 'Case 1', input: 'prices = [7,1,5,3,6,4]', expectedOutput: '5', isHidden: false },
      { label: 'Case 2', input: 'prices = [7,6,4,3,1]', expectedOutput: '0', isHidden: false },
      { label: 'Case 3', input: 'prices = [2,4,1]', expectedOutput: '2', isHidden: false },
      { label: 'Case 4 (Hidden)', input: 'prices = [1,2,3,4,5]', expectedOutput: '4', isHidden: true },
      { label: 'Case 5 (Stress)', input: 'n = 50,000 volatile prices', expectedOutput: '9940', isHidden: true },
      { label: 'Case 6 (Boss)', input: 'n = 100,000 descending + spike', expectedOutput: '9999', isHidden: true },
    ],
    starterCode: {
      python: `class Solution:\n    def maxProfit(self, prices: list[int]) -> int:\n        # Write your solution here\n        pass`,
      cpp: `class Solution {\npublic:\n    int maxProfit(vector<int>& prices) {\n        // Write your solution here\n        \n    }\n};`,
      java: `class Solution {\n    public int maxProfit(int[] prices) {\n        // Write your solution here\n        \n    }\n}`,
      c: `int maxProfit(int* prices, int pricesSize) {\n    // Write your solution here\n    \n}`,
    },
  },
  200: {
    methodName: 'numIslands',
    statement:
      "Given an m x n 2D binary grid representing a map of '1's (land) and '0's (water), return the number of islands surrounded by water.",
    hint: "Iterate over every cell; whenever you find '1', increment island count and flood-fill all connected land cells using DFS or BFS.",
    constraints: ['1 <= m, n <= 300', "grid[i][j] is '0' or '1'."],
    examples: [
      { input: 'grid = [["1","1","0"],["1","1","0"],["0","0","1"]]', output: '2', explanation: 'Two disconnected land clusters.' },
    ],
    testCases: [
      { label: 'Case 1', input: 'grid = 4x5 single island', expectedOutput: '1', isHidden: false },
      { label: 'Case 2', input: 'grid = 4x5 three islands', expectedOutput: '3', isHidden: false },
      { label: 'Case 3', input: 'grid = [["0","0"],["0","0"]]', expectedOutput: '0', isHidden: false },
      { label: 'Case 4 (Hidden)', input: 'grid = diagonal checkerboard', expectedOutput: '5', isHidden: true },
      { label: 'Case 5 (Stress)', input: 'grid = 150x150 spiral island', expectedOutput: '1', isHidden: true },
      { label: 'Case 6 (Boss)', input: 'grid = 300x300 archipelago', expectedOutput: '450', isHidden: true },
    ],
    starterCode: {
      python: `class Solution:\n    def numIslands(self, grid: list[list[str]]) -> int:\n        # Write your solution here\n        pass`,
      cpp: `class Solution {\npublic:\n    int numIslands(vector<vector<char>>& grid) {\n        // Write your solution here\n        \n    }\n};`,
      java: `class Solution {\n    public int numIslands(char[][] grid) {\n        // Write your solution here\n        \n    }\n}`,
      c: `int numIslands(char** grid, int gridSize, int* gridColSize) {\n    // Write your solution here\n    \n}`,
    },
  },
  322: {
    methodName: 'coinChange',
    statement:
      'You are given an integer array coins representing coins of different denominations and an integer amount. Return the fewest number of coins needed to make up that amount, or -1 if impossible.',
    hint: 'Use bottom-up 1D DP where dp[a] = min(dp[a], 1 + dp[a - coin]) for every coin <= a.',
    constraints: ['1 <= coins.length <= 12', '0 <= amount <= 10^4'],
    examples: [
      { input: 'coins = [1,2,5], amount = 11', output: '3', explanation: '11 = 5 + 5 + 1.' },
      { input: 'coins = [2], amount = 3', output: '-1', explanation: 'Cannot make 3 using only 2s.' },
    ],
    testCases: [
      { label: 'Case 1', input: 'coins = [1,2,5], amount = 11', expectedOutput: '3', isHidden: false },
      { label: 'Case 2', input: 'coins = [2], amount = 3', expectedOutput: '-1', isHidden: false },
      { label: 'Case 3', input: 'coins = [1], amount = 0', expectedOutput: '0', isHidden: false },
      { label: 'Case 4 (Hidden)', input: 'coins = [1,3,4], amount = 6', expectedOutput: '2', isHidden: true },
      { label: 'Case 5 (Stress)', input: 'coins = [1,7,10], amount = 2000', expectedOutput: '200', isHidden: true },
      { label: 'Case 6 (Boss)', input: 'coins = [2,5,10,1], amount = 9999', expectedOutput: '1002', isHidden: true },
    ],
    starterCode: {
      python: `class Solution:\n    def coinChange(self, coins: list[int], amount: int) -> int:\n        # Write your solution here\n        pass`,
      cpp: `class Solution {\npublic:\n    int coinChange(vector<int>& coins, int amount) {\n        // Write your solution here\n        \n    }\n};`,
      java: `class Solution {\n    public int coinChange(int[] coins, int amount) {\n        // Write your solution here\n        \n    }\n}`,
      c: `int coinChange(int* coins, int coinsSize, int amount) {\n    // Write your solution here\n    \n}`,
    },
  },
  125: {
    methodName: 'isPalindrome',
    statement:
      'A phrase is a palindrome if, after converting all uppercase letters into lowercase letters and removing all non-alphanumeric characters, it reads the same forward and backward. Return true if s is a palindrome.',
    hint: 'Use two pointers from both ends, skipping non-alphanumeric characters and comparing lowercased chars.',
    constraints: ['1 <= s.length <= 2 * 10^5', 's consists only of printable ASCII characters.'],
    examples: [
      { input: 's = "A man, a plan, a canal: Panama"', output: 'true', explanation: '"amanaplanacanalpanama" is a palindrome.' },
    ],
    testCases: [
      { label: 'Case 1', input: 's = "A man, a plan, a canal: Panama"', expectedOutput: 'true', isHidden: false },
      { label: 'Case 2', input: 's = "race a car"', expectedOutput: 'false', isHidden: false },
      { label: 'Case 3', input: 's = " "', expectedOutput: 'true', isHidden: false },
      { label: 'Case 4 (Hidden)', input: 's = "0P"', expectedOutput: 'false', isHidden: true },
      { label: 'Case 5 (Stress)', input: 'n = 100,000 mirrored chars', expectedOutput: 'true', isHidden: true },
      { label: 'Case 6 (Boss)', input: 'n = 200,000 punctuation mix', expectedOutput: 'true', isHidden: true },
    ],
    starterCode: {
      python: `class Solution:\n    def isPalindrome(self, s: str) -> bool:\n        # Write your solution here\n        pass`,
      cpp: `class Solution {\npublic:\n    bool isPalindrome(string s) {\n        // Write your solution here\n        \n    }\n};`,
      java: `class Solution {\n    public boolean isPalindrome(String s) {\n        // Write your solution here\n        \n    }\n}`,
      c: `bool isPalindrome(char* s) {\n    // Write your solution here\n    \n}`,
    },
  },
  3: {
    methodName: 'lengthOfLongestSubstring',
    statement:
      'Given a string s, find the length of the longest substring without repeating characters.',
    hint: 'Slide a window [left, right] and store each character last-seen index in a map to jump left forward on duplicates.',
    constraints: ['0 <= s.length <= 5 * 10^4', 's consists of English letters, digits, symbols and spaces.'],
    examples: [
      { input: 's = "abcabcbb"', output: '3', explanation: 'The answer is "abc", with the length of 3.' },
    ],
    testCases: [
      { label: 'Case 1', input: 's = "abcabcbb"', expectedOutput: '3', isHidden: false },
      { label: 'Case 2', input: 's = "bbbbb"', expectedOutput: '1', isHidden: false },
      { label: 'Case 3', input: 's = "pwwkew"', expectedOutput: '3', isHidden: false },
      { label: 'Case 4 (Hidden)', input: 's = ""', expectedOutput: '0', isHidden: true },
      { label: 'Case 5 (Stress)', input: 'n = 25,000 ASCII cycle', expectedOutput: '95', isHidden: true },
      { label: 'Case 6 (Boss)', input: 'n = 50,000 unique tail', expectedOutput: '62', isHidden: true },
    ],
    starterCode: {
      python: `class Solution:\n    def lengthOfLongestSubstring(self, s: str) -> int:\n        # Write your solution here\n        pass`,
      cpp: `class Solution {\npublic:\n    int lengthOfLongestSubstring(string s) {\n        // Write your solution here\n        \n    }\n};`,
      java: `class Solution {\n    public int lengthOfLongestSubstring(String s) {\n        // Write your solution here\n        \n    }\n}`,
      c: `int lengthOfLongestSubstring(char* s) {\n    // Write your solution here\n    \n}`,
    },
  },
  70: {
    methodName: 'climbStairs',
    statement:
      'You are climbing a staircase. It takes n steps to reach the top. Each time you can either climb 1 or 2 steps. In how many distinct ways can you climb to the top?',
    hint: 'Ways to reach step i equals ways(i - 1) + ways(i - 2) — compute iteratively with two variables in O(1) space.',
    constraints: ['1 <= n <= 45'],
    examples: [
      { input: 'n = 3', output: '3', explanation: '1+1+1, 1+2, or 2+1.' },
    ],
    testCases: [
      { label: 'Case 1', input: 'n = 2', expectedOutput: '2', isHidden: false },
      { label: 'Case 2', input: 'n = 3', expectedOutput: '3', isHidden: false },
      { label: 'Case 3', input: 'n = 5', expectedOutput: '8', isHidden: false },
      { label: 'Case 4 (Hidden)', input: 'n = 10', expectedOutput: '89', isHidden: true },
      { label: 'Case 5 (Stress)', input: 'n = 30', expectedOutput: '1346269', isHidden: true },
      { label: 'Case 6 (Boss)', input: 'n = 45', expectedOutput: '1836311903', isHidden: true },
    ],
    starterCode: {
      python: `class Solution:\n    def climbStairs(self, n: int) -> int:\n        # Write your solution here\n        pass`,
      cpp: `class Solution {\npublic:\n    int climbStairs(int n) {\n        // Write your solution here\n        \n    }\n};`,
      java: `class Solution {\n    public int climbStairs(int n) {\n        // Write your solution here\n        \n    }\n}`,
      c: `int climbStairs(int n) {\n    // Write your solution here\n    \n}`,
    },
  },
};

function slugToCamelCase(slug: string): string {
  const parts = slug
    .replace(/[^a-z0-9-]/gi, '')
    .split('-')
    .filter(Boolean);
  if (parts.length === 0) return 'solve';
  const raw =
    parts[0].toLowerCase() +
    parts
      .slice(1, 4)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join('');
  return /^[0-9]/.test(raw) ? `solve${raw}` : raw;
}

function buildGenericEmptyStub(entry: RawTop150Entry, methodName: string): Record<Language, string> {
  const isStringTopic =
    entry.subject === 'Sliding Window' ||
    entry.title.toLowerCase().includes('string') ||
    entry.title.toLowerCase().includes('word') ||
    entry.title.toLowerCase().includes('palindrome') ||
    entry.title.toLowerCase().includes('anagram');

  if (isStringTopic) {
    return {
      python: `class Solution:\n    def ${methodName}(self, s: str) -> int:\n        # Write your ${entry.targetComplexity} solution here\n        pass`,
      cpp: `class Solution {\npublic:\n    int ${methodName}(string s) {\n        // Write your ${entry.targetComplexity} solution here\n        \n    }\n};`,
      java: `class Solution {\n    public int ${methodName}(String s) {\n        // Write your ${entry.targetComplexity} solution here\n        \n    }\n}`,
      c: `int ${methodName}(char* s) {\n    // Write your ${entry.targetComplexity} solution here\n    \n}`,
    };
  }

  return {
    python: `class Solution:\n    def ${methodName}(self, nums: list[int]) -> int:\n        # Write your ${entry.targetComplexity} solution here\n        pass`,
    cpp: `class Solution {\npublic:\n    int ${methodName}(vector<int>& nums) {\n        // Write your ${entry.targetComplexity} solution here\n        \n    }\n};`,
    java: `class Solution {\n    public int ${methodName}(int[] nums) {\n        // Write your ${entry.targetComplexity} solution here\n        \n    }\n}`,
    c: `int ${methodName}(int* nums, int numsSize) {\n    // Write your ${entry.targetComplexity} solution here\n    \n}`,
  };
}

export function buildTop150Problems(): Problem[] {
  return TOP_150_RAW.map((entry) => {
    const curated = CURATED_PROBLEMS[entry.lcNumber];
    const methodName = curated?.methodName || slugToCamelCase(entry.slug);
    const maxPoints = entry.difficulty === 'Easy' ? 400 : entry.difficulty === 'Medium' ? 700 : 1000;
    const xpReward = entry.difficulty === 'Easy' ? 120 : entry.difficulty === 'Medium' ? 240 : 420;
    const timeLimitMs = entry.difficulty === 'Hard' ? 1500 : 1000;
    const baseWeight = entry.difficulty === 'Easy' ? 9 : entry.difficulty === 'Medium' ? 15 : 21;
    const acceptanceRate =
      entry.difficulty === 'Easy'
        ? 56 + ((entry.lcNumber * 7) % 24)
        : entry.difficulty === 'Medium'
        ? 38 + ((entry.lcNumber * 11) % 22)
        : 22 + ((entry.lcNumber * 13) % 18);

    const testCases: TestCase[] = (
      curated?.testCases || [
        { label: 'Case 1', input: `input = [2, 7, 11, 15]`, expectedOutput: 'true / expected_1', isHidden: false },
        { label: 'Case 2', input: `input = [1, 3, 5, 7, 9]`, expectedOutput: 'expected_2', isHidden: false },
        { label: 'Case 3', input: `input = [0] (single element)`, expectedOutput: 'expected_3', isHidden: false },
        { label: 'Case 4 (Hidden)', input: 'Corner boundary input', expectedOutput: 'verified', isHidden: true },
        { label: 'Case 5 (Stress)', input: 'N = 50,000 stress input', expectedOutput: 'verified', isHidden: true },
        { label: 'Case 6 (Boss)', input: 'N = 100,000 max constraints', expectedOutput: 'verified', isHidden: true },
      ]
    ).map((tc, i) => ({
      ...tc,
      id: `lc-${entry.lcNumber}-tc${i + 1}`,
      weightMs: baseWeight + [0, 3, 7, 14, 42, 68][i],
    }));

    return {
      id: `lc-${entry.lcNumber}`,
      code: `#${entry.lcNumber}`,
      lcNumber: entry.lcNumber,
      index: entry.index,
      title: entry.title,
      subject: entry.subject,
      difficulty: entry.difficulty,
      maxPoints,
      xpReward,
      acceptanceRate,
      timeLimitMs,
      memoryLimitMb: 256,
      targetComplexity: entry.targetComplexity,
      methodName,
      tags: [entry.subject, entry.difficulty],
      statement:
        curated?.statement ||
        `Solve "${entry.title}" (Problem #${entry.lcNumber} · ${entry.subject}). Implement the function ${methodName}(...) targeting ${entry.targetComplexity} time complexity so your hanging hero clears all 6 test cases within ${timeLimitMs}ms.`,
      hint:
        curated?.hint ||
        `Apply the classic ${entry.subject} technique to avoid nested brute-force scans and hit ${entry.targetComplexity}.`,
      constraints: curated?.constraints || [
        `Topic: ${entry.subject} · Top 150 Challenge #${entry.index}`,
        `Target Time Complexity: ${entry.targetComplexity}`,
        `Time Limit: ${timeLimitMs}ms · Memory Limit: 256 MB`,
      ],
      examples: curated?.examples || [
        {
          input: testCases[0].input,
          output: testCases[0].expectedOutput,
          explanation: `Standard sample case verifying ${methodName}(...) behavior.`,
        },
        {
          input: testCases[1].input,
          output: testCases[1].expectedOutput,
          explanation: `Second public example checking general ordering and edge inputs.`,
        },
      ],
      testCases,
      starterCode: curated?.starterCode || buildGenericEmptyStub(entry, methodName),
    };
  });
}

export const ALL_150_SUBJECTS: string[] = Array.from(
  new Set(TOP_150_RAW.map((item) => item.subject))
);
