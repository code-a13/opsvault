package com.opsvault.search;

import com.opsvault.issue.IssueRepository;
import com.opsvault.issue.NoteRepository;
import com.opsvault.issue.QueryRepository;
import com.opsvault.search.SearchDto.*;
import com.opsvault.tablemap.DbTableRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class GlobalSearchService {

    private final IssueRepository issueRepository;
    private final QueryRepository queryRepository;
    private final NoteRepository noteRepository;
    private final DbTableRepository dbTableRepository;

    public GlobalSearchService(IssueRepository issueRepository,
                               QueryRepository queryRepository,
                               NoteRepository noteRepository,
                               DbTableRepository dbTableRepository) {
        this.issueRepository = issueRepository;
        this.queryRepository = queryRepository;
        this.noteRepository = noteRepository;
        this.dbTableRepository = dbTableRepository;
    }

    @Transactional(readOnly = true)
    public SearchResponse search(String query) {
        if (query == null || query.isBlank()) {
            return new SearchResponse(List.of(), List.of(), List.of(), List.of());
        }
        String kw = query.trim();

        List<IssueHit> issues = issueRepository.searchAllModules(kw).stream()
                .map(i -> new IssueHit(i.getId(), i.getModule().getId(), i.getModule().getName(),
                        i.getAccountName(), i.getIssueName(), i.getIssueDate()))
                .toList();

        List<QueryHit> queries = queryRepository.searchAllModules(kw).stream()
                .map(q -> new QueryHit(q.getId(), q.getModule().getId(), q.getModule().getName(),
                        q.getIssue() != null ? q.getIssue().getId() : null, q.getTitle(), q.getSqlText()))
                .toList();

        List<NoteHit> notes = noteRepository.searchAllModules(kw).stream()
                .map(n -> new NoteHit(n.getId(), n.getModule().getId(), n.getModule().getName(),
                        n.getIssue() != null ? n.getIssue().getId() : null, n.getContent()))
                .toList();

        List<TableHit> tables = dbTableRepository.searchAllModules(kw).stream()
                .map(t -> new TableHit(t.getId(), t.getModule().getId(), t.getModule().getName(),
                        t.getTableName(), t.getDescription()))
                .toList();

        return new SearchResponse(issues, queries, notes, tables);
    }
}