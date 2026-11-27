export default function TaskSearchBar({
  searchQuery,
  onSearchChange,
  selectedCategory,
  onCategoryChange,
  categories = [],
  filterDate,
  onDateChange,
  onReset,
  totalCount = 0,
  filteredCount = 0
}) {
  const isFiltering = Boolean(searchQuery.trim() || selectedCategory || filterDate);

  return (
    <div className="task-search-filter-bar" aria-label="Filter active tasks">
      <div className="search-filter-inputs">
        {/* Keyword Search */}
        <div className="search-input-wrap">
          <span className="search-input-icon" aria-hidden="true">
            🔍
          </span>
          <input
            type="search"
            className="search-input-field"
            value={searchQuery}
            onChange={e => onSearchChange(e.target.value)}
            placeholder="Search active tasks, notes…"
            aria-label="Search active tasks"
          />
          {searchQuery && (
            <button
              type="button"
              className="search-clear-btn"
              onClick={() => onSearchChange("")}
              title="Clear search"
              aria-label="Clear search"
            >
              ✕
            </button>
          )}
        </div>

        {/* Category Dropdown */}
        <div className="search-category-wrap">
          <select
            className="search-category-select"
            value={selectedCategory}
            onChange={e => onCategoryChange(e.target.value)}
            aria-label="Filter by category"
          >
            <option value="">📁 All Categories</option>
            {categories.map(cat => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        {/* Optional Date Filter */}
        <div
          className="search-date-wrap"
          title="Optional: filter tasks by due date or created date"
        >
          <span className="search-date-label">📅 Date:</span>
          <input
            type="date"
            className="search-date-input"
            value={filterDate}
            onChange={e => onDateChange(e.target.value)}
            aria-label="Optional date filter"
          />
          {filterDate && (
            <button
              type="button"
              className="search-clear-btn"
              onClick={() => onDateChange("")}
              title="Clear date filter"
              aria-label="Clear date filter"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* Active filter indicators and reset */}
      {isFiltering && (
        <div className="search-active-pills">
          <span className="filter-count-badge">
            Showing <strong>{filteredCount}</strong> of <strong>{totalCount}</strong> active tasks
          </span>
          {searchQuery.trim() && (
            <span className="filter-active-tag">
              Keyword: “{searchQuery.trim()}”
              <button
                type="button"
                className="filter-tag-del"
                onClick={() => onSearchChange("")}
                aria-label="Remove keyword filter"
              >
                ✕
              </button>
            </span>
          )}
          {selectedCategory && (
            <span className="filter-active-tag">
              Category: {selectedCategory}
              <button
                type="button"
                className="filter-tag-del"
                onClick={() => onCategoryChange("")}
                aria-label="Remove category filter"
              >
                ✕
              </button>
            </span>
          )}
          {filterDate && (
            <span className="filter-active-tag">
              Date: {filterDate}
              <button
                type="button"
                className="filter-tag-del"
                onClick={() => onDateChange("")}
                aria-label="Remove date filter"
              >
                ✕
              </button>
            </span>
          )}
          <button
            type="button"
            className="btn btn-small btn-filter-reset"
            onClick={onReset}
          >
            Clear all filters
          </button>
        </div>
      )}
    </div>
  );
}
