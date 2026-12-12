package com.opsvault.search;

import java.time.LocalDate;
import java.util.List;

public class SearchDto {

    public record IssueHit(Long id, Long moduleId, String moduleName, String accountName, String issueName, LocalDate issueDate) {}
    public record QueryHit(Long id, Long moduleId, String moduleName, Long issueId, String title, String sqlText) {}
    public record NoteHit(Long id, Long moduleId, String moduleName, Long issueId, String content) {}
    public record TableHit(Long id, Long moduleId, String moduleName, String tableName, String description) {}

    public record SearchResponse(
            List<IssueHit> issues,
            List<QueryHit> queries,
            List<NoteHit> notes,
            List<TableHit> tables
    ) {}
}