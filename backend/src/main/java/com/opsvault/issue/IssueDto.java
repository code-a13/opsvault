package com.opsvault.issue;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

public class IssueDto {

    public record IssueRequest(
            @NotNull(message = "moduleId is required") Long moduleId,
            @NotBlank(message = "accountName is required") String accountName,
            @NotBlank(message = "issueName is required") String issueName,
            LocalDate issueDate
    ) {}

    public record IssueSummary(
            Long id,
            Long moduleId,
            String accountName,
            String issueName,
            LocalDate issueDate,
            LocalDateTime createdAt,
            LocalDateTime updatedAt
    ) {}

    public record QueryRequest(
            @NotNull(message = "moduleId is required") Long moduleId,
            Long issueId,
            @NotBlank(message = "title is required") String title,
            @NotBlank(message = "sqlText is required") String sqlText,
            Integer displayOrder
    ) {}

    public record QueryResponse(
            Long id,
            Long moduleId,
            Long issueId,
            String title,
            String sqlText,
            int displayOrder,
            LocalDateTime updatedAt
    ) {}

    public record NoteRequest(
            @NotNull(message = "moduleId is required") Long moduleId,
            Long issueId,
            @NotBlank(message = "content is required") String content
    ) {}

    public record NoteResponse(
            Long id,
            Long moduleId,
            Long issueId,
            String content,
            LocalDateTime createdAt,
            LocalDateTime updatedAt
    ) {}

    public record IssueDetail(
            Long id,
            Long moduleId,
            String accountName,
            String issueName,
            LocalDate issueDate,
            LocalDateTime createdAt,
            LocalDateTime updatedAt,
            List<QueryResponse> queries,
            List<NoteResponse> notes
    ) {}
}