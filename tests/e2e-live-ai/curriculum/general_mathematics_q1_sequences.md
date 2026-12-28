# General Mathematics, Quarter 1: Patterns, Sequences, and Series

Written for the end-to-end tests. It stands in for the DepEd files, which are not kept in this repository.

## Learning competency

Identify and describe arithmetic and geometric patterns in data. Construct explicit and recursive rules for sequences. Solve contextual problems involving finite series.

## Key definitions

A sequence is an ordered list of numbers. Each number in the list is a term, and $a_n$ names the term in position $n$. A series is the sum of the terms of a sequence.

An arithmetic sequence has a common difference $d$: each term is the previous term plus $d$. In 5, 8, 11, 14 the common difference is 3. The recursive rule is $a_n = a_{n-1} + d$ and the explicit rule is $a_n = a_1 + (n - 1)d$.

A geometric sequence has a common ratio $r$: each term is the previous term multiplied by $r$. In 2, 6, 18, 54 the common ratio is 3. The recursive rule is $a_n = a_{n-1} \cdot r$ and the explicit rule is $a_n = a_1 r^{n-1}$.

## Telling the patterns apart

To identify a pattern in data, subtract consecutive terms. If every difference is the same, the pattern is arithmetic. If not, divide each term by the one before it. If every ratio is the same, the pattern is geometric. If neither is constant, the pattern is neither arithmetic nor geometric. The square numbers 1, 4, 9, 16 are an example, because their differences are 3, 5, 7 and their ratios are not constant.

Two terms are never enough to identify a pattern. The list 2, 4 could continue as 6, 8 (arithmetic) or as 8, 16 (geometric).

## Worked examples

Example 1. A student saves 50 pesos in the first week and 20 pesos more each week after that. The savings per week are 50, 70, 90, 110. The differences are all 20, so the pattern is arithmetic with $a_1 = 50$ and $d = 20$. In week 10 the student saves $a_{10} = 50 + 9(20) = 230$ pesos.

Example 2. A bacteria culture starts with 100 cells and doubles every hour: 100, 200, 400, 800. The ratios are all 2, so the pattern is geometric with $a_1 = 100$ and $r = 2$. The sixth term is $a_6 = 100 \cdot 2^5 = 3200$ cells.

Example 3. A theater has 12 seats in the first row and 2 more seats in each following row. Row 8 has $a_8 = 12 + 7(2) = 26$ seats.

## Finite series

The sum of the first $n$ terms of an arithmetic sequence is $S_n = \frac{n}{2}(a_1 + a_n)$. For 50, 70, 90, 110 the sum is $\frac{4}{2}(50 + 110) = 320$.

The sum of the first $n$ terms of a geometric sequence with $r \neq 1$ is $S_n = \frac{a_1(1 - r^n)}{1 - r}$. For 2, 6, 18, 54 the sum is $\frac{2(1 - 81)}{1 - 3} = 80$.

## Common mistakes

Using $n$ in place of $n - 1$ in the explicit rule gives the term after the one wanted. Dividing in the wrong order gives the reciprocal of the common ratio. A decreasing arithmetic sequence has a negative common difference, for example 20, 15, 10 with $d = -5$.

## Practice

1. Is 7, 12, 17, 22 arithmetic or geometric? Answer: arithmetic, with $d = 5$.
2. Is 81, 27, 9, 3 arithmetic or geometric? Answer: geometric, with $r = \frac{1}{3}$.
3. Find the 12th term of 4, 7, 10. Answer: $4 + 11(3) = 37$.
